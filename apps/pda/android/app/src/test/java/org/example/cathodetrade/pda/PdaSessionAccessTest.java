package org.example.cathodetrade.pda;

public class PdaSessionAccessTest {
    public static void main(String[] args) {
        String first = PdaSessionAccess.receiptBucket("http://127.0.0.1:3001", "SIM-A");
        check(!first.equals(PdaSessionAccess.receiptBucket("http://127.0.0.1:3001", "SIM-B")));
        check(!first.equals(PdaSessionAccess.receiptBucket("http://127.0.0.1:3011", "SIM-A")));
        check(!PdaSessionAccess.receiptBucket("abc", "de").equals(PdaSessionAccess.receiptBucket("ab", "cde")));
        check(PdaSessionAccess.receiptBucket("http://127.0.0.1:3001", "").isEmpty());
        check(PdaSessionAccess.receiptBucket("", "SIM-A").isEmpty());
        check(PdaSessionAccess.isActive("sample", 20, 19));
        check(!PdaSessionAccess.isActive("sample", 20, 20));
        check(!PdaSessionAccess.isActive("sample", 20, 21));
        check(!PdaSessionAccess.isActive("", 20, 19));
        check(PdaSessionAccess.isActive("sample", 0, 19));
        check(PdaSessionAccess.sameServer("http://127.0.0.1:3001", "http://127.0.0.1:3001"));
        check(!PdaSessionAccess.sameServer("http://127.0.0.1:3001", "http://127.0.0.1:3011"));
        check(!PdaSessionAccess.sameServer("", ""));
        System.out.println("PdaSessionAccessTest passed: 13 cases");
    }

    private static void check(boolean value) {
        if (!value) throw new AssertionError();
    }
}
