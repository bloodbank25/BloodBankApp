// تعديلات تطبيق Android:
// 1) السماح بالاتصال بحاسوب المختبر عبر الشبكة المحلية (http)
// 2) ربط التطبيق بشبكة Wi-Fi دائماً: إذا كانت شبكة المركز بلا إنترنت يحوّل Android
//    الاتصالات تلقائياً إلى بيانات الهاتف فلا يصل التطبيق إلى الحاسوب؛ هذا يمنع ذلك.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
const appDir = join(here, '..', 'android', 'app', 'src', 'main');

const manifest = join(appDir, 'AndroidManifest.xml');
let xml = readFileSync(manifest, 'utf8');
if (!xml.includes('usesCleartextTraffic')) xml = xml.replace('<application', '<application\n        android:usesCleartextTraffic="true"');
if (!xml.includes('ACCESS_NETWORK_STATE')) xml = xml.replace('<uses-permission android:name="android.permission.INTERNET" />', '<uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />');
writeFileSync(manifest, xml);
console.log('Patched', manifest);

const activity = join(appDir, 'java', 'iq', 'nineveh', 'zawraa', 'lab', 'MainActivity.java');
if (!existsSync(activity)) { console.error('MainActivity.java not found at', activity); process.exit(1); }
writeFileSync(activity, `package iq.nineveh.zawraa.lab;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private ConnectivityManager connectivity;
    private ConnectivityManager.NetworkCallback wifiCallback;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        bindToWifi();
    }

    /** Route the app's traffic over Wi-Fi whenever Wi-Fi is connected (the lab computer is on the local Wi-Fi). */
    private void bindToWifi() {
        try {
            connectivity = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            NetworkRequest request = new NetworkRequest.Builder()
                .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                .build();
            wifiCallback = new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(Network network) {
                    connectivity.bindProcessToNetwork(network);
                }

                @Override
                public void onLost(Network network) {
                    connectivity.bindProcessToNetwork(null);
                }
            };
            connectivity.registerNetworkCallback(request, wifiCallback);
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onDestroy() {
        try {
            if (connectivity != null && wifiCallback != null) connectivity.unregisterNetworkCallback(wifiCallback);
        } catch (Exception ignored) {
        }
        super.onDestroy();
    }
}
`);
console.log('Patched', activity);
