package nz.fishingnz.app.data

import android.app.PendingIntent
import android.content.Intent
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import nz.fishingnz.app.MainActivity
import nz.fishingnz.app.R

class FishdaysMessagingService : FirebaseMessagingService() {
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onNewToken(token: String) {
        NotificationStore.initialize(applicationContext)
        NotificationStore.onNewToken(token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        I18n.initialize(applicationContext)
        NotificationStore.initialize(applicationContext)

        val title = message.notification?.title ?: message.data["title"] ?: getString(R.string.app_name)
        val body = message.notification?.body ?: message.data["body"] ?: return
        val category = message.data["category"] ?: "announcement"
        val deliveryId = message.data["delivery_id"].orEmpty()
        val actionType = message.data["action_type"].orEmpty()
        val actionTarget = message.data["action_target"].orEmpty()

        serviceScope.launch { NotificationStore.refreshInbox() }

        if (!TripReminders.notificationsAllowed(applicationContext)) return

        val channel = when (category) {
            "suggestion" -> NotificationStore.CHANNEL_SUGGESTIONS
            "rules" -> NotificationStore.CHANNEL_RULES
            else -> NotificationStore.CHANNEL_ANNOUNCEMENTS
        }

        val intent = Intent(applicationContext, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(NotificationStore.EXTRA_DELIVERY_ID, deliveryId)
            putExtra(NotificationStore.EXTRA_ACTION_TYPE, actionType)
            putExtra(NotificationStore.EXTRA_ACTION_TARGET, actionTarget)
        }
        val requestCode = deliveryId.hashCode().takeIf { it != 0 } ?: System.currentTimeMillis().toInt()
        val open = PendingIntent.getActivity(
            applicationContext,
            requestCode,
            intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )

        val notification = NotificationCompat.Builder(applicationContext, channel)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()

        try {
            NotificationManagerCompat.from(applicationContext).notify(requestCode, notification)
        } catch (_: SecurityException) {
            // Permission withdrawn.
        }
    }
}
