package com.worktimeot.app;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private volatile String pendingQuickAction = null;

    private final class WidgetBridge {
        @JavascriptInterface
        public String consumePendingAction() {
            String action = pendingQuickAction;
            pendingQuickAction = null;
            return action == null ? "" : action;
        }

        @JavascriptInterface
        public String getAppVersionName() {
            try {
                PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
                return info.versionName == null ? "" : info.versionName;
            } catch (PackageManager.NameNotFoundException e) {
                return "";
            }
        }

        @JavascriptInterface
        public int getAppVersionCode() {
            try {
                PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    return (int) info.getLongVersionCode();
                }
                return info.versionCode;
            } catch (PackageManager.NameNotFoundException e) {
                return 0;
            }
        }

        @JavascriptInterface
        public boolean openDownloadUrl(String url) {
            if (url == null || !url.startsWith("https://")) {
                return false;
            }
            try {
                Intent viewIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                viewIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(viewIntent);
                return true;
            } catch (Exception e) {
                return false;
            }
        }
    }

    private static String extractQuickAction(Intent intent) {
        if (intent == null) return null;
        String extra = intent.getStringExtra(WorkTimeWidgetProvider.EXTRA_QUICK_ACTION);
        if ("slot1".equals(extra) || "slot2".equals(extra) || "holiday".equals(extra)) {
            return extra;
        }
        Uri data = intent.getData();
        if (data != null) {
            String q = data.getQueryParameter("quick");
            if ("slot1".equals(q) || "slot2".equals(q) || "holiday".equals(q)) {
                return q;
            }
        }
        return null;
    }

    private void dispatchQuickActionToWebView(String action) {
        if (action == null || getBridge() == null) return;
        WebView webView = getBridge().getWebView();
        if (webView == null) return;
        String js = "window.dispatchEvent(new CustomEvent('worktime-quick-action',{detail:'" + action + "'}));";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        String action = extractQuickAction(getIntent());
        if (action != null) {
            pendingQuickAction = action;
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new WidgetBridge(), "WorkTimeWidget");
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String action = extractQuickAction(intent);
        if (action != null) {
            pendingQuickAction = action;
            dispatchQuickActionToWebView(action);
        }
    }
}
