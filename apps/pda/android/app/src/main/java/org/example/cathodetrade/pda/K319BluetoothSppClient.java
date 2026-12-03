package org.example.cathodetrade.pda;

import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothSocket;

import java.io.IOException;
import java.io.OutputStream;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

final class K319BluetoothSppClient {
    static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");

    private BluetoothSocket socket;
    private BluetoothSocket pendingSocket;
    private BluetoothDevice connectedDevice;

    void connect(final BluetoothAdapter adapter, final BluetoothDevice device, int timeoutMs) throws IOException {
        if (device == null) {
            throw new IOException("未选择设备");
        }

        disconnectQuietly();
        if (adapter != null) {
            adapter.cancelDiscovery();
        }

        final BluetoothSocket nextSocket = device.createRfcommSocketToServiceRecord(SPP_UUID);
        synchronized (this) {
            pendingSocket = nextSocket;
        }
        final AtomicReference<IOException> failure = new AtomicReference<>();
        final CountDownLatch completed = new CountDownLatch(1);
        Thread connectThread = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    nextSocket.connect();
                } catch (IOException error) {
                    failure.set(error);
                } finally {
                    completed.countDown();
                }
            }
        }, "k319-spp-connect");
        connectThread.start();

        boolean finished;
        try {
            finished = completed.await(timeoutMs, TimeUnit.MILLISECONDS);
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            closeQuietly(nextSocket);
            throw new IOException("连接被中断");
        }

        if (!finished) {
            closeQuietly(nextSocket);
            clearPendingSocket(nextSocket);
            throw new IOException("连接超时");
        }

        IOException error = failure.get();
        if (error != null) {
            closeQuietly(nextSocket);
            clearPendingSocket(nextSocket);
            throw error;
        }

        try {
            nextSocket.getOutputStream();
        } catch (IOException outputError) {
            closeQuietly(nextSocket);
            clearPendingSocket(nextSocket);
            throw outputError;
        }

        synchronized (this) {
            if (pendingSocket != nextSocket) {
                closeQuietly(nextSocket);
                throw new IOException("连接被取消");
            }
            socket = nextSocket;
            pendingSocket = null;
            connectedDevice = device;
        }
    }

    synchronized boolean isConnected() {
        return isSocketUsable(socket);
    }

    synchronized boolean isConnectedTo(BluetoothDevice device) {
        if (!isSocketUsable(socket) || connectedDevice == null || device == null) {
            return false;
        }
        return safeAddress(connectedDevice).equals(safeAddress(device));
    }

    synchronized BluetoothDevice getConnectedDevice() {
        return connectedDevice;
    }

    void write(byte[] payload) throws IOException {
        if (payload == null || payload.length == 0) {
            throw new IOException("打印指令为空");
        }
        BluetoothSocket currentSocket;
        synchronized (this) {
            currentSocket = socket;
        }
        if (currentSocket == null || !currentSocket.isConnected()) {
            throw new IOException("K319 尚未连接");
        }
        try {
            OutputStream output = currentSocket.getOutputStream();
            output.write(payload);
            output.flush();
        } catch (IOException error) {
            disconnectQuietly();
            throw error;
        }
    }

    void writeChunked(byte[] payload, int chunkSizeBytes, long delayMs) throws IOException {
        if (payload == null || payload.length == 0) {
            throw new IOException("打印指令为空");
        }
        int safeChunkSize = chunkSizeBytes > 0 ? chunkSizeBytes : 4096;
        BluetoothSocket currentSocket;
        synchronized (this) {
            currentSocket = socket;
        }
        if (currentSocket == null || !currentSocket.isConnected()) {
            throw new IOException("K319 尚未连接");
        }
        try {
            OutputStream output = currentSocket.getOutputStream();
            for (int offset = 0; offset < payload.length; offset += safeChunkSize) {
                int count = Math.min(safeChunkSize, payload.length - offset);
                output.write(payload, offset, count);
                output.flush();
                if (delayMs > 0 && offset + count < payload.length) {
                    try {
                        Thread.sleep(delayMs);
                    } catch (InterruptedException error) {
                        Thread.currentThread().interrupt();
                        throw new IOException("打印发送被中断");
                    }
                }
            }
        } catch (IOException error) {
            disconnectQuietly();
            throw error;
        }
    }

    synchronized void disconnect() throws IOException {
        BluetoothSocket currentSocket = socket;
        BluetoothSocket currentPendingSocket = pendingSocket;
        socket = null;
        pendingSocket = null;
        connectedDevice = null;
        if (currentPendingSocket != null && currentPendingSocket != currentSocket) {
            closeQuietly(currentPendingSocket);
        }
        if (currentSocket != null) {
            currentSocket.close();
        }
    }

    void disconnectQuietly() {
        try {
            disconnect();
        } catch (IOException ignored) {
            // 测试页释放连接失败不应影响 PDA 业务状态。
        }
    }

    private static void closeQuietly(BluetoothSocket bluetoothSocket) {
        if (bluetoothSocket == null) return;
        try {
            bluetoothSocket.close();
        } catch (IOException ignored) {
            // 连接失败后的资源回收，不影响业务流程。
        }
    }

    private synchronized void clearPendingSocket(BluetoothSocket bluetoothSocket) {
        if (pendingSocket == bluetoothSocket) {
            pendingSocket = null;
        }
    }

    private static boolean isSocketUsable(BluetoothSocket bluetoothSocket) {
        if (bluetoothSocket == null || !bluetoothSocket.isConnected()) {
            return false;
        }
        try {
            bluetoothSocket.getOutputStream();
            return true;
        } catch (IOException error) {
            return false;
        }
    }

    private static String safeAddress(BluetoothDevice device) {
        if (device == null) {
            return "";
        }
        try {
            String address = device.getAddress();
            return address == null ? "" : address;
        } catch (SecurityException error) {
            return "";
        }
    }
}
