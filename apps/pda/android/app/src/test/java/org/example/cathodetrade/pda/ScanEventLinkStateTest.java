package org.example.cathodetrade.pda;

public class ScanEventLinkStateTest {
    public static void main(String[] args) {
        ScanEventLinkState state = new ScanEventLinkState();

        assertFalse(state.canReuse("SIM-YL-20350411-000002", "inbound"), "empty state is not reusable");

        state.remember("scan-1", "SCAN-20350412-000001", "SIM-YL-20350411-000002", "inbound");
        assertTrue(state.canReuse("SIM-YL-20350411-000002", "inbound"), "same QR and action reuses scan event");
        assertFalse(state.hasSubmittedWorkRequest("SIM-YL-20350411-000002", "inbound"), "scan event alone does not block work request");
        assertEquals("scan-1", state.scanEventId(), "scan id is retained");
        assertEquals("SCAN-20350412-000001", state.scanEventCode(), "scan code is retained");

        assertFalse(state.canReuse("SIM-YL-20350411-000003", "inbound"), "changed QR must not reuse scan event");
        assertFalse(state.canReuse("SIM-YL-20350411-000002", "outsource_issue"), "changed action must not reuse scan event");

        state.markWorkRequestSubmitted("PDAREQ-20350412-000002");
        assertTrue(state.hasSubmittedWorkRequest("SIM-YL-20350411-000002", "inbound"), "same QR and action blocks duplicate work request");
        assertEquals("PDAREQ-20350412-000002", state.workRequestCode(), "submitted request code is retained");
        assertFalse(state.hasSubmittedWorkRequest("SIM-YL-20350411-000003", "inbound"), "changed QR allows a new work request");
        assertFalse(state.hasSubmittedWorkRequest("SIM-YL-20350411-000002", "outsource_issue"), "changed action allows a new work request");

        state.clear();
        assertFalse(state.canReuse("SIM-YL-20350411-000002", "inbound"), "cleared state is not reusable");
        assertFalse(state.hasSubmittedWorkRequest("SIM-YL-20350411-000002", "inbound"), "clear removes submitted work request state");
        assertEquals("", state.scanEventId(), "clear removes scan id");
        assertEquals("", state.scanEventCode(), "clear removes scan code");
        assertEquals("", state.workRequestCode(), "clear removes work request code");
    }

    private static void assertTrue(boolean value, String message) {
        if (!value) throw new AssertionError(message);
    }

    private static void assertFalse(boolean value, String message) {
        if (value) throw new AssertionError(message);
    }

    private static void assertEquals(String expected, String actual, String message) {
        if (!expected.equals(actual)) {
            throw new AssertionError(message + ": expected " + expected + " but got " + actual);
        }
    }
}
