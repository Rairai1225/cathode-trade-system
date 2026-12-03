package org.example.cathodetrade.pda;

/** The login server and the account together identify receipts on a shared device. */
final class PdaSessionAccess {
    static String receiptBucket(String server, String account) {
        if (server.isEmpty() || account.isEmpty()) return "";
        return "receipts:" + server.length() + ":" + server + account;
    }

    static boolean isActive(String token, long expiresAt, long now) {
        return !token.isEmpty() && (expiresAt == 0 || expiresAt > now);
    }

    static boolean sameServer(String loginServer, String requestedServer) {
        return !loginServer.isEmpty() && loginServer.equals(requestedServer);
    }
}
