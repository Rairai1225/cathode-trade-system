# Android handheld scanning for ternary cathode materials

[简体中文](README.md) · [English](README.en.md) · [日本語](README.ja.md)

Warehouse staff scan a raw material label with an Android handheld (PDA) to check the material, batch and storage location. They can also enter the QR code ID by hand. The public demo account can look up labels. Staff with recording permission can save a scan or submit a request to receive goods, issue them or draw materials for production. Web users review the requests.

## Connect to the local demo

Start the demo service on your computer using the [project setup instructions](../../README.en.md#quick-start). By default it accepts connections only from that computer. On the handheld, open **Settings and account**, enter the address below and select **Save and test connection**.

| Device | How to connect | Address to enter on the device |
| --- | --- | --- |
| Android emulator supplied with Android Studio | Run the emulator on the computer hosting the demo service. | `http://10.0.2.2:3001` |
| Physical Android handheld | Enable USB debugging on the handheld, connect the USB cable and approve the debugging prompt. Install Android Platform Tools on the computer. On the computer, run `adb reverse tcp:3001 tcp:3001` to forward the connection over USB. | `http://127.0.0.1:3001` |

Joining the same Wi-Fi network alone does not give a physical device access to this local service. Bluetooth connects the handheld to the K319 printer. Looking up label details also requires a connection to the computer running the demo.

## Look up a raw material label with the viewer account

1. On the web and handheld, sign in with `viewer@example.test` and password `portfolio-demo`.
2. In the web app's **QR code register**, find an ID beginning with `SIM-YL-` and copy the full ID.
3. On the handheld, select **Look up a QR record**. Scan the corresponding label or enter the full ID. Select **Look up QR details** and check the material name, batch and storage location.

## Record a scan or submit a work request

- **Save a scan** to record what was scanned and when. The stock quantity stays the same.
- **Submit a work request** for a receipt, stock issue or production material withdrawal. Enter the details on the corresponding screen and submit. The system links the scan to the request for review in the web app.
- **After a disconnection**, the screen keeps what you entered. Once the connection returns, look up the record in the web app before deciding whether to try again. The handheld does not resend offline activity automatically. **Recent scans** shows the last ten successful acknowledgements received by the current account on this device. Open one to see its details. Closing it returns you to the same record. Local acknowledgements saved before the account-tracking upgrade have no account attached. You can still look up the corresponding work in the web app.

## Print a test label

Pair the K319 in Android's Bluetooth settings, then open **Settings and account → Test K319 printer**. Once connected, load 76 mm × 130 mm label stock and select **Print one test label**. Check the printed label for legibility and confirm that the sheet feeds correctly. This test is available without recording permission and has no effect on stock quantities. This public version has not been retested on a physical K319.

## Build the Android app

The development setup uses Gradle 8.13, JDK 17 or a compatible version, Android SDK Platform 25 and Build Tools 35.0.0. Add Gradle to `PATH` and set `ANDROID_HOME`. In the `android` folder inside this directory, run `./gradlew assembleDebug`. On Windows use `gradlew.bat assembleDebug`. The first download of the Android Gradle plugin requires access to the plugin repository.

To check three-language messages, repeat scans and separation of records by account without a handheld, run the following in the `android` folder. The checks require a JDK and use fictional IDs.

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
