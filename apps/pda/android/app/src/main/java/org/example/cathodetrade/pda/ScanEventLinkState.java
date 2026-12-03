package org.example.cathodetrade.pda;

final class ScanEventLinkState {
    private String scanEventId = "";
    private String scanEventCode = "";
    private String rawContent = "";
    private String actionCode = "";
    private String workRequestCode = "";

    void remember(String nextScanEventId, String nextScanEventCode, String nextRawContent, String nextActionCode) {
        scanEventId = clean(nextScanEventId);
        scanEventCode = clean(nextScanEventCode);
        rawContent = clean(nextRawContent);
        actionCode = clean(nextActionCode);
    }

    boolean canReuse(String currentRawContent, String currentActionCode) {
        return !scanEventId.isEmpty()
            && rawContent.equals(clean(currentRawContent))
            && actionCode.equals(clean(currentActionCode));
    }

    void markWorkRequestSubmitted(String nextWorkRequestCode) {
        workRequestCode = clean(nextWorkRequestCode);
    }

    boolean hasSubmittedWorkRequest(String currentRawContent, String currentActionCode) {
        return !workRequestCode.isEmpty() && canReuse(currentRawContent, currentActionCode);
    }

    String scanEventId() {
        return scanEventId;
    }

    String scanEventCode() {
        return scanEventCode;
    }

    String workRequestCode() {
        return workRequestCode;
    }

    void clear() {
        scanEventId = "";
        scanEventCode = "";
        rawContent = "";
        actionCode = "";
        workRequestCode = "";
    }

    private static String clean(String value) {
        return value == null ? "" : value.trim();
    }
}
