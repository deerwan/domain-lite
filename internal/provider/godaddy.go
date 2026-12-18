package provider

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// godaddyProvider 实现 GoDaddy 开发者 API（v1）。
// 鉴权：请求头 Authorization: sso-key <key>:<secret>，无需签名。
type godaddyProvider struct {
	key    string
	secret string
	client *http.Client
	base   string
}

func newGodaddy(key, secret string) DnsProvider {
	return &godaddyProvider{
		key:    key,
		secret: secret,
		client: &http.Client{Timeout: 15 * time.Second},
		base:   "https://api.godaddy.com/v1",
	}
}

func (p *godaddyProvider) auth(req *http.Request) {
	req.Header.Set("Authorization", "sso-key "+p.key+":"+p.secret)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
}

type godaddyDomain struct {
	Domain string `json:"domain"`
}

type godaddyRecord struct {
	Type     string   `json:"type"`
	Name     string   `json:"name"`
	TTL      int      `json:"ttl"`
	Data     []string `json:"data"`
	Priority int      `json:"priority"`
}

func (p *godaddyProvider) ListZones(ctx context.Context) ([]Zone, error) {
	const pageSize = 100
	out := make([]Zone, 0)
	for offset := 0; offset < 100000; offset += pageSize {
		u := fmt.Sprintf("%s/domains?statuses=ACTIVE&limit=%d&offset=%d", p.base, pageSize, offset)
		req, _ := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
		p.auth(req)
		resp, err := p.client.Do(req)
		if err != nil {
			return nil, err
		}
		if resp.StatusCode != http.StatusOK {
			err = statusErr("godaddy list domains", resp)
			resp.Body.Close()
			return nil, err
		}
		var ds []godaddyDomain
		err = json.NewDecoder(resp.Body).Decode(&ds)
		resp.Body.Close()
		if err != nil {
			return nil, err
		}
		for _, d := range ds {
			out = append(out, Zone{ID: d.Domain, Name: d.Domain})
		}
		if len(ds) < pageSize {
			break
		}
	}
	return out, nil
}

func (p *godaddyProvider) ListRecords(ctx context.Context, zoneID string) ([]Record, error) {
	url := fmt.Sprintf("%s/domains/%s/records", p.base, zoneID)
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	p.auth(req)
	resp, err := p.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, statusErr("godaddy list records", resp)
	}
	body, _ := io.ReadAll(resp.Body)
	records := []Record{}
	trimmed := strings.TrimSpace(string(body))
	if strings.HasPrefix(trimmed, "{") {
		// 按类型分组的对象：{"A":[{...}],"MX":[{...}]}
		byType := map[string][]godaddyRecord{}
		if err := json.Unmarshal(body, &byType); err == nil {
			for _, arr := range byType {
				for _, r := range arr {
					records = append(records, godaddyToRecord(r))
				}
			}
		}
	} else {
		// 数组形式
		var arr []godaddyRecord
		if err := json.Unmarshal(body, &arr); err == nil {
			for _, r := range arr {
				records = append(records, godaddyToRecord(r))
			}
		}
	}
	return records, nil
}

func godaddyToRecord(r godaddyRecord) Record {
	content := strings.Join(r.Data, ",")
	return Record{
		ID:       encodeID(r.Type, r.Name, content),
		Name:     r.Name,
		Type:     r.Type,
		Content:  content,
		TTL:      r.TTL,
		Priority: r.Priority,
	}
}

func (p *godaddyProvider) CreateRecord(ctx context.Context, zoneID string, r Record) (string, error) {
	rec := godaddyRecord{Type: r.Type, Name: r.Name, TTL: ttlOf(r.TTL), Data: splitContent(r.Content)}
	if strings.EqualFold(r.Type, "MX") {
		rec.Priority = r.Priority
	}
	body, _ := json.Marshal([]godaddyRecord{rec})
	endpoint := fmt.Sprintf("%s/domains/%s/records", p.base, zoneID)
	req, _ := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	p.auth(req)
	resp, err := p.client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return "", statusErr("godaddy create record", resp)
	}
	return encodeID(r.Type, r.Name, r.Content), nil
}

// recordsByTypeName 读取某域名下指定 type+name 的全部记录。
// GoDaddy 的写接口按 type+name 整组生效，必须先读全量再改，否则同名多值记录会被覆盖。
func (p *godaddyProvider) recordsByTypeName(ctx context.Context, zoneID, typ, name string) ([]godaddyRecord, error) {
	u := fmt.Sprintf("%s/domains/%s/records/%s/%s", p.base, zoneID, url.PathEscape(typ), url.PathEscape(name))
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	p.auth(req)
	resp, err := p.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, statusErr("godaddy get records", resp)
	}
	var recs []godaddyRecord
	if err := json.NewDecoder(resp.Body).Decode(&recs); err != nil {
		return nil, err
	}
	return recs, nil
}

func (p *godaddyProvider) putRecords(ctx context.Context, zoneID, typ, name string, recs []godaddyRecord) error {
	body, _ := json.Marshal(recs)
	u := fmt.Sprintf("%s/domains/%s/records/%s/%s", p.base, zoneID, url.PathEscape(typ), url.PathEscape(name))
	req, _ := http.NewRequestWithContext(ctx, http.MethodPut, u, bytes.NewReader(body))
	p.auth(req)
	resp, err := p.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return statusErr("godaddy update records", resp)
	}
	return nil
}

func (p *godaddyProvider) removeRecordContent(ctx context.Context, zoneID, typ, name, content string) error {
	recs, err := p.recordsByTypeName(ctx, zoneID, typ, name)
	if err != nil {
		return err
	}
	remaining := make([]godaddyRecord, 0, len(recs))
	removed := false
	for _, rec := range recs {
		if strings.Join(rec.Data, ",") == content {
			removed = true
			continue
		}
		remaining = append(remaining, rec)
	}
	if !removed {
		return fmt.Errorf("godaddy: 记录不存在")
	}
	if len(remaining) == 0 {
		u := fmt.Sprintf("%s/domains/%s/records/%s/%s", p.base, zoneID, url.PathEscape(typ), url.PathEscape(name))
		req, _ := http.NewRequestWithContext(ctx, http.MethodDelete, u, nil)
		p.auth(req)
		resp, err := p.client.Do(req)
		if err != nil {
			return err
		}
		defer resp.Body.Close()
		if resp.StatusCode >= 300 {
			return statusErr("godaddy delete record", resp)
		}
		return nil
	}
	return p.putRecords(ctx, zoneID, typ, name, remaining)
}

func (p *godaddyProvider) UpdateRecord(ctx context.Context, zoneID string, recordID string, r Record) error {
	parts := decodeID(recordID)
	if len(parts) < 3 {
		return fmt.Errorf("godaddy: 无效的记录 ID")
	}
	oldType, oldName := parts[0], parts[1]
	oldContent := strings.Join(parts[2:], "|")

	// type 或 name 发生变化时，先创建新记录再删除旧记录，避免中途失败丢数据。
	if !strings.EqualFold(r.Type, oldType) || r.Name != oldName {
		if _, err := p.CreateRecord(ctx, zoneID, r); err != nil {
			return err
		}
		return p.removeRecordContent(ctx, zoneID, oldType, oldName, oldContent)
	}

	recs, err := p.recordsByTypeName(ctx, zoneID, oldType, oldName)
	if err != nil {
		return err
	}
	rec := godaddyRecord{Type: r.Type, Name: r.Name, TTL: ttlOf(r.TTL), Data: splitContent(r.Content)}
	if strings.EqualFold(r.Type, "MX") {
		rec.Priority = r.Priority
	}
	found := false
	for i := range recs {
		if strings.Join(recs[i].Data, ",") == oldContent {
			recs[i] = rec
			found = true
			break
		}
	}
	if !found {
		return fmt.Errorf("godaddy: 记录不存在")
	}
	return p.putRecords(ctx, zoneID, oldType, oldName, recs)
}

func (p *godaddyProvider) DeleteRecord(ctx context.Context, zoneID string, recordID string) error {
	parts := decodeID(recordID)
	if len(parts) < 3 {
		return fmt.Errorf("godaddy: 无效的记录 ID")
	}
	return p.removeRecordContent(ctx, zoneID, parts[0], parts[1], strings.Join(parts[2:], "|"))
}
