package com.worktimeot.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;

public class WorkTimeWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_QUICK_LOG = "com.worktimeot.app.QUICK_ACTION";
    public static final String EXTRA_QUICK_ACTION = "quick_action";

    private static PendingIntent createQuickPendingIntent(
            Context context,
            int requestCode,
            String quickAction
    ) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(ACTION_QUICK_LOG);
        intent.setData(Uri.parse("worktimeot://quick?quick=" + quickAction));
        intent.putExtra(EXTRA_QUICK_ACTION, quickAction);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static void updateSingleWidget(
            Context context,
            AppWidgetManager manager,
            int appWidgetId
    ) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_worktime_ot);

        views.setOnClickPendingIntent(
                R.id.btn_widget_slot1,
                createQuickPendingIntent(context, 101 + appWidgetId * 10, "slot1")
        );
        views.setOnClickPendingIntent(
                R.id.btn_widget_slot2,
                createQuickPendingIntent(context, 102 + appWidgetId * 10, "slot2")
        );
        views.setOnClickPendingIntent(
                R.id.btn_widget_holiday,
                createQuickPendingIntent(context, 103 + appWidgetId * 10, "holiday")
        );

        // Clicking header opens main app
        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPending = PendingIntent.getActivity(
                context,
                100 + appWidgetId * 10,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_logo, openPending);

        manager.updateAppWidget(appWidgetId, views);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateSingleWidget(context, appWidgetManager, appWidgetId);
        }
    }
}
