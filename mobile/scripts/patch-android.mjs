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
    private ConnectivityManager.NetworkCallback callback;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        watchNetworks();
    }

    /**
     * When Wi-Fi is connected, send the app's traffic over Wi-Fi (the lab computer is on the
     * local Wi-Fi, and Android may otherwise prefer mobile data if the Wi-Fi has no internet).
     * When a VPN such as Tailscale is active, do not bind, so the secure "from anywhere" link works.
     */
    private void watchNetworks() {
        try {
            connectivity = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            NetworkRequest request = new NetworkRequest.Builder()
                .removeCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN)
                .build();
            callback = new ConnectivityManager.NetworkCallback() {
                @Override public void onAvailable(Network network) { reevaluate(); }
                @Override public void onLost(Network network) { reevaluate(); }
                @Override public void onCapabilitiesChanged(Network network, NetworkCapabilities caps) { reevaluate(); }
            };
            connectivity.registerNetworkCallback(request, callback);
            reevaluate();
        } catch (Exception ignored) {
        }
    }

    private synchronized void reevaluate() {
        try {
            Network wifi = null;
            boolean vpn = false;
            for (Network n : connectivity.getAllNetworks()) {
                NetworkCapabilities c = connectivity.getNetworkCapabilities(n);
                if (c == null) continue;
                if (c.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) vpn = true;
                else if (c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) wifi = n;
            }
            connectivity.bindProcessToNetwork(vpn ? null : wifi);
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onDestroy() {
        try {
            if (connectivity != null && callback != null) connectivity.unregisterNetworkCallback(callback);
        } catch (Exception ignored) {
        }
        super.onDestroy();
    }
}
`);
console.log('Patched', activity);
