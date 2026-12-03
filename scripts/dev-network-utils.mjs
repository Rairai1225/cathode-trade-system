export const deviceConnectionGuide = [
  "在项目根目录打开两个终端，分别运行 npm run dev:api 和 npm run dev:web。",
  "电脑浏览器打开 http://127.0.0.1:3000/。后端状态可在 http://127.0.0.1:3001/api/v1/health 查看。",
  "Android 官方模拟器：在手持端「设置 / 账号」中将服务器地址填为 http://10.0.2.2:3001。",
  "Android 真机：用 USB 连接电脑并授权 USB 调试。电脑已安装 ADB 且只连接一台设备时，运行 adb reverse tcp:3001 tcp:3001。",
  "然后在手持端填写 http://127.0.0.1:3001。用完后在电脑运行 adb reverse --remove tcp:3001。",
].join("\n");
