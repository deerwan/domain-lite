import { reactive } from "vue";
import type { FormRules } from "element-plus";

/** 登录校验：仅要求非空。账号密码由后端环境变量初始化，格式不受前端限制 */
const loginRules = reactive<FormRules>({
  password: [
    {
      validator: (rule, value, callback) => {
        if (value === "") {
          callback(new Error("请输入密码"));
        } else {
          callback();
        }
      },
      trigger: "blur"
    }
  ]
});

export { loginRules };
