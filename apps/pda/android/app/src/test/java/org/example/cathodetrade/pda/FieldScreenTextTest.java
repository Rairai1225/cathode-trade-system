package org.example.cathodetrade.pda;

/** Runs on the host JVM without a device or a printer. */
public class FieldScreenTextTest {
    public static void main(String[] args) {
        equal("Scan production issue", FieldScreenText.translate("生产领用扫码", 1));
        equal("生産払出スキャン", FieldScreenText.translate("生产领用扫码", 2));
        equal("生产领用扫码", FieldScreenText.translate("生产领用扫码", 0));

        // A user can enter a label or use it inside a barcode, including newlines and our own delimiter.
        String[] values = {"生产领用扫码", "已生成", "SIM-原料仓-03", "2.50 kg", "备注：已登录\n数量：0.000 kg", "\uE0002:原料"};
        for (String value : values) {
            String original = "备注：" + FieldScreenText.raw(value);
            equal("备注：" + value, FieldScreenText.translate(original, 0));
            equal("Note: " + value, FieldScreenText.translate(original, 1));
            equal("備考：" + value, FieldScreenText.translate(original, 2));
        }

        equal("Current action: Scan raw material receipt\nAction code: inbound",
            FieldScreenText.translate("当前动作：原料入库扫码\n动作代码：inbound", 1));
        equal("現在の操作：原料入庫スキャン\n操作コード：inbound",
            FieldScreenText.translate("当前动作：原料入库扫码\n动作代码：inbound", 2));
        equal("This account can look up labels only.", FieldScreenText.translate("当前账号只可查询标签。", 1));
        equal("このアカウントはラベルの照会専用です。", FieldScreenText.translate("当前账号只可查询标签。", 2));
        equal("This account can save scans and submit work requests.", FieldScreenText.translate("当前账号可以保存扫码记录、提交作业申请。", 1));
        equal("このアカウントではスキャン記録の保存と作業申請の提出ができます。", FieldScreenText.translate("当前账号可以保存扫码记录、提交作业申请。", 2));
        equal("Signed in.", FieldScreenText.translate("登录成功。", 1));
        equal("ログインしました。", FieldScreenText.translate("登录成功。", 2));
        System.out.println("FieldScreenTextTest passed: 29 cases");
    }

    private static void equal(String expected, String actual) {
        if (!expected.equals(actual)) throw new AssertionError("expected " + expected + ", received " + actual);
    }
}
