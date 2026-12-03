# 三元正极材料加工贸易 · 现场扫码

[简体中文](README.md) · [English](README.en.md) · [日本語](README.ja.md)

仓库人员可以用 Android 手持扫码机（PDA）扫描原料标签，核对物料、批次和库位，也可以手动输入二维码编号。公开演示账号可以查询标签。有登记权限的账号还可以保存扫码记录，或就收发货、生产领料等业务提交作业申请，由网页端人员复核。

## 连接本机演示服务

请先按[项目首页](../../README.md)的步骤，在电脑上启动演示服务。服务默认只接受这台电脑本机的连接。在扫码机的「设置与账号」填写对应地址，再点「保存并测试连接」。

| 使用设备 | 连接方法 | 扫码机上填写的地址 |
| --- | --- | --- |
| Android Studio 自带的 Android 模拟器 | 在运行演示服务的电脑上打开模拟器。 | `http://10.0.2.2:3001` |
| Android 真机 | 在设备上开启 USB 调试，用 USB 线连接电脑并确认调试授权。电脑需安装 Android 平台工具。在电脑上执行 `adb reverse tcp:3001 tcp:3001`，通过 USB 转发连接。 | `http://127.0.0.1:3001` |

真机仅与电脑连接同一个 Wi-Fi 时，无法直接访问本机演示服务。蓝牙用于连接 K319 打印机，查询标签需要单独连接电脑上的演示服务。

## 用只读账号查一张原料标签

1. 在网页和扫码机上使用同一个演示账号 `viewer@example.test`，口令为 `portfolio-demo`。
2. 在网页的「二维码台账」找到一条以 `SIM-YL-` 开头的记录，复制完整编号。
3. 在扫码机上点「扫码查询台账」，扫描对应标签或输入完整编号，再点「查询二维码详情」。核对物料名称、批次和库位。

## 有登记权限时可以做什么

- **保存扫码记录**会留下本次扫描的内容和时间，库存数量保持原数。
- **提交作业申请**适用于收货、发料、生产领用等场景。在对应页面填写现场情况后提交，系统会把本次扫码记录关联到申请。网页端人员可以查看并复核。
- 遇到断网时，当前页会保留输入。恢复连接后，先在网页端查这笔记录，再决定是否重试。扫码机不会自动补传。「最近扫码记录」保存当前账号在这台设备上最近收到的十条成功回执。点击其中一条可查看详情，关闭后回到该条记录。升级前的本机回执没有记录所属账号，仍可登录网页查询相应业务。

## 打印测试标签

在 Android 系统中配对 K319，再打开「设置与账号」里的「测试 K319 打印机」。连接后装好 76 mm × 130 mm 标签纸，点「试打一张标签」，到打印机上确认是否出纸、文字是否清晰。这一步不需要登记权限，也不会增减库存。本公开版本尚未在 K319 真机上复测。

## 构建 Android 应用

开发环境使用 Gradle 8.13、JDK 17 或兼容版本、Android SDK Platform 25 和 Build Tools 35.0.0。将 Gradle 加入 PATH 并设置 ANDROID_HOME。在本目录下的 `android` 文件夹运行 `./gradlew assembleDebug`。Windows 使用 `gradlew.bat assembleDebug`。首次获取 Android Gradle 插件需要能访问插件仓库。


如需在没有设备的电脑上复查三语提示、重复扫码和账号隔离，在 `android` 目录运行以下命令。需要 JDK，测试使用虚构编号。

```sh
classes=$(mktemp -d)
pkg=org/example/cathodetrade/pda
javac -encoding UTF-8 -d "$classes" \
  "app/src/main/java/$pkg/FieldScreenText.java" \
  "app/src/main/java/$pkg/ScanEventLinkState.java" \
  "app/src/main/java/$pkg/PdaSessionAccess.java" \
  app/src/test/java/"$pkg"/*.java
for test in FieldScreenTextTest ScanEventLinkStateTest PdaSessionAccessTest; do
  java -cp "$classes" "org.example.cathodetrade.pda.$test" || exit 1
done
```
