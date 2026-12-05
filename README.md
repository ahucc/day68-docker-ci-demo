# Day68/Day69 实测工程

这个仓库把两讲的示例合在一起：Docker Compose 拉起 `api` 和 `db`，GitHub Actions 每次推送都跑测试、静态校验和真实容器校验。

## 本地命令

```bash
npm ci
npm test
npm run verify:static
npm run verify
```

`verify:static` 只用 js-yaml 检查结构；`verify` 在 Docker 可用时会构建镜像、启动 Compose、请求 `/health`、打印日志并清理容器。

## 端口与环境变量

- api：`http://127.0.0.1:3000/health`
- db：`postgres:16-alpine`
- `DATABASE_URL`：通过 compose 注入，不写进 Dockerfile

## 退出状态

脚本末尾输出 `RESULT ok` 表示通过；任何一项失败会输出 `FAIL ...` 并以非零状态退出。
