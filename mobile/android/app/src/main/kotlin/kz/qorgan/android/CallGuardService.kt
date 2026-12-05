package kz.qorgan.android

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.telecom.Call
import android.telecom.CallScreeningService
import kz.qorgan.core.CallCompanion
import kz.qorgan.core.Lang

/**
 * Bound by Android when the user has given QORGAN the call-screening role (Android 10+). Per the platform
 * documentation, a screening app that is not the default dialer is only asked about calls from numbers that
 * are not in the user's contacts, so QORGAN learns that a call is "unknown" without reading the contacts.
 *
 * It never blocks, silences or rejects a call: it answers "allow" at once and only posts a notification that
 * opens the call companion. The number is passed to the companion in memory, for the number check; it is not
 * stored or sent anywhere.
 */
class CallGuardService : CallScreeningService() {
    override fun onScreenCall(details: Call.Details) {
        // Always allow, and answer first: the system waits for this response before ringing.
        respondToCall(details, CallResponse.Builder().build())
        if (Build.VERSION.SDK_INT >= 29 && details.callDirection != Call.Details.DIRECTION_INCOMING) return
        val number = details.handle?.schemeSpecificPart
        notify(this, number)
    }

    companion object {
        private const val CHANNEL = "unknown_calls"
        private const val ID = 4102
        const val EXTRA_NUMBER = "kz.qorgan.android.extra.NUMBER"
        const val EXTRA_FROM_CALL = "kz.qorgan.android.extra.FROM_CALL"

        fun lang(ctx: Context) = Lang.fromLocale(if (Build.VERSION.SDK_INT >= 24) ctx.resources.configuration.locales[0].language else null)

        fun canNotify(ctx: Context) = Build.VERSION.SDK_INT < 33 ||
            ctx.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

        fun notify(ctx: Context, number: String?) {
            if (!canNotify(ctx)) return
            val lang = lang(ctx)
            val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
            if (Build.VERSION.SDK_INT >= 26) {
                nm.createNotificationChannel(NotificationChannel(CHANNEL, CallCompanion.Text.channel.pick(lang), NotificationManager.IMPORTANCE_HIGH))
            }
            val open = Intent(ctx, CompanionActivity::class.java)
                .putExtra(EXTRA_FROM_CALL, true)
                .putExtra(EXTRA_NUMBER, number)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            val pi = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            @Suppress("DEPRECATION")
            val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(ctx, CHANNEL) else Notification.Builder(ctx).setPriority(Notification.PRIORITY_HIGH)
            val n = b.setSmallIcon(R.drawable.ic_qorgan)
                .setContentTitle(CallCompanion.Text.notifTitle.pick(lang))
                .setContentText(CallCompanion.Text.notifBody.pick(lang))
                .setCategory(Notification.CATEGORY_CALL)
                // The lock screen shows that a companion is available, not the number.
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setAutoCancel(true)
                .setTimeoutAfter(10 * 60 * 1000L)
                .setContentIntent(pi)
                .addAction(Notification.Action.Builder(null, CallCompanion.Text.notifAction.pick(lang), pi).build())
                .build()
            nm.notify(ID, n)
        }
    }
}
