import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button, Result, Space } from "antd";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export default class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Unhandled UI error:", error, info);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <Result
        status="error"
        title="页面出错了"
        subTitle={error.message || "发生未知错误，请重试或返回首页。"}
        extra={
          <Space>
            <Button
              type="primary"
              onClick={() => this.setState({ error: null })}
            >
              重试
            </Button>
            <Button
              onClick={() => {
                window.location.hash = "#/";
                this.setState({ error: null });
              }}
            >
              返回首页
            </Button>
          </Space>
        }
      />
    );
  }
}
