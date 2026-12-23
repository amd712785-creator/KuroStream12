package com.kurostream.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Map;

/**
 * Native CINEFLIX FCM handler supporting rich poster notifications (BigPictureStyle)
 * and interactive Quick Action buttons (Watch Now / Open Episode, View Details,
 * Add to Watchlist, Remind Me Later) when the app is in background or closed.
 */
public class CineflixMessagingService extends FirebaseMessagingService {
    public static final String EXTRA_FROM_NOTIFICATION = "cineflix_from_notification";
    public static final String EXTRA_ACTION_ID = "cineflix_action_id";
    public static final String EXTRA_NOTIFICATION_ID = "cineflix_notification_id";
    public static final String EXTRA_TITLE = "cineflix_title";
    public static final String EXTRA_MESSAGE = "cineflix_message";
    public static final String EXTRA_ACTION_URL = "cineflix_action_url";
    public static final String EXTRA_POSTER_URL = "cineflix_poster_url";
    public static final String EXTRA_CONTENT_TYPE = "cineflix_content_type";
    public static final String EXTRA_CONTENT_ID = "cineflix_content_id";
    public static final String EXTRA_ANIME_ID = "cineflix_anime_id";
    public static final String EXTRA_MOVIE_ID = "cineflix_movie_id";
    public static final String EXTRA_EPISODE_NUMBER = "cineflix_episode_number";

    private static final String DEFAULT_CHANNEL_ID = "cineflix_streaming_channel";
    private static final String SILENT_CHANNEL_ID = "cineflix_silent_channel";

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        // Capacitor PushNotifications plugin synchronizes refreshed tokens on next launch/foreground.
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);

        Map<String, String> data = remoteMessage.getData();
        RemoteMessage.Notification notif = remoteMessage.getNotification();

        String title = nonEmpty(data.get("title"), notif != null ? notif.getTitle() : "CINEFLIX");
        String body = nonEmpty(data.get("message"),
                nonEmpty(data.get("body"), notif != null ? notif.getBody() : "New update available."));
        String posterUrl = nonEmpty(data.get("posterUrl"),
                notif != null && notif.getImageUrl() != null ? notif.getImageUrl().toString() : "");
        String channelId = nonEmpty(data.get("channelId"), DEFAULT_CHANNEL_ID);
        String notificationId = nonEmpty(data.get("notificationId"),
                String.valueOf(System.currentTimeMillis()));
        String contentType = nonEmpty(data.get("contentType"), "announcement");
        String contentId = nonEmpty(data.get("contentId"), "");
        String animeId = nonEmpty(data.get("animeId"), "");
        String movieId = nonEmpty(data.get("movieId"), "");
        String episodeNumber = nonEmpty(data.get("episodeNumber"), "");
        String actionUrl = nonEmpty(data.get("actionUrl"), "");
        boolean showPoster = !"false".equalsIgnoreCase(data.get("showPoster"));

        ensureChannel(channelId);

        int reqBase = Math.abs(notificationId.hashCode() % 100000) * 10;

        PendingIntent contentIntent = buildActionPendingIntent(
                reqBase, "tap", notificationId, title, body, actionUrl, posterUrl,
                contentType, contentId, animeId, movieId, episodeNumber
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, channelId)
                .setSmallIcon(R.mipmap.ic_launcher_foreground)
                .setColor(Color.parseColor("#EF4444"))
                .setContentTitle(title)
                .setContentText(body)
                .setSubText("CINEFLIX")
                .setAutoCancel(true)
                .setPriority(SILENT_CHANNEL_ID.equals(channelId)
                        ? NotificationCompat.PRIORITY_LOW
                        : NotificationCompat.PRIORITY_HIGH)
                .setContentIntent(contentIntent);

        if (!posterUrl.isEmpty() && showPoster && posterUrl.startsWith("https://")) {
            Bitmap poster = downloadBoundedBitmap(posterUrl);
            if (poster != null) {
                builder.setLargeIcon(poster);
                builder.setStyle(new NotificationCompat.BigPictureStyle()
                        .bigPicture(poster)
                        .bigLargeIcon((Bitmap) null)
                        .setBigContentTitle(title)
                        .setSummaryText(body));
            } else {
                builder.setStyle(new NotificationCompat.BigTextStyle().bigText(body));
            }
        } else {
            builder.setStyle(new NotificationCompat.BigTextStyle().bigText(body));
        }

        // Quick Action buttons tailored to real content type
        boolean hasEpisode = !episodeNumber.isEmpty() && !"0".equals(episodeNumber);
        boolean isMedia = !animeId.isEmpty() || !movieId.isEmpty()
                || "anime".equals(contentType) || "movie".equals(contentType)
                || "episode".equals(contentType) || "series".equals(contentType);

        if (isMedia) {
            String primaryLabel = hasEpisode ? "Open Episode" : "Watch Now";
            String primaryAction = hasEpisode ? "open_episode" : "watch_now";
            builder.addAction(
                    0,
                    primaryLabel,
                    buildActionPendingIntent(reqBase + 1, primaryAction, notificationId, title, body,
                            actionUrl, posterUrl, contentType, contentId, animeId, movieId, episodeNumber)
            );
            if (!animeId.isEmpty()) {
                builder.addAction(
                        0,
                        "Add to Watchlist",
                        buildActionPendingIntent(reqBase + 2, "add_watchlist", notificationId, title, body,
                                actionUrl, posterUrl, contentType, contentId, animeId, movieId, episodeNumber)
                );
            } else {
                builder.addAction(
                        0,
                        "View Details",
                        buildActionPendingIntent(reqBase + 2, "view_details", notificationId, title, body,
                                actionUrl, posterUrl, contentType, contentId, animeId, movieId, episodeNumber)
                );
            }
            builder.addAction(
                    0,
                    "Remind Later",
                    buildActionPendingIntent(reqBase + 3, "remind_later", notificationId, title, body,
                            actionUrl, posterUrl, contentType, contentId, animeId, movieId, episodeNumber)
            );
        } else if (!actionUrl.isEmpty()) {
            builder.addAction(
                    0,
                    "View Details",
                    buildActionPendingIntent(reqBase + 1, "view_details", notificationId, title, body,
                            actionUrl, posterUrl, contentType, contentId, animeId, movieId, episodeNumber)
            );
        }

        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(reqBase, builder.build());
        }
    }

    private PendingIntent buildActionPendingIntent(
            int requestCode,
            String actionId,
            String notificationId,
            String title,
            String message,
            String actionUrl,
            String posterUrl,
            String contentType,
            String contentId,
            String animeId,
            String movieId,
            String episodeNumber
    ) {
        Intent intent = new Intent(this, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        intent.putExtra(EXTRA_FROM_NOTIFICATION, true);
        intent.putExtra(EXTRA_ACTION_ID, actionId);
        intent.putExtra(EXTRA_NOTIFICATION_ID, notificationId);
        intent.putExtra(EXTRA_TITLE, title);
        intent.putExtra(EXTRA_MESSAGE, message);
        intent.putExtra(EXTRA_ACTION_URL, actionUrl);
        intent.putExtra(EXTRA_POSTER_URL, posterUrl);
        intent.putExtra(EXTRA_CONTENT_TYPE, contentType);
        intent.putExtra(EXTRA_CONTENT_ID, contentId);
        intent.putExtra(EXTRA_ANIME_ID, animeId);
        intent.putExtra(EXTRA_MOVIE_ID, movieId);
        intent.putExtra(EXTRA_EPISODE_NUMBER, episodeNumber);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(this, requestCode, intent, flags);
    }

    private void ensureChannel(String channelId) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(channelId) != null) return;

        boolean isSilent = SILENT_CHANNEL_ID.equals(channelId);
        NotificationChannel channel = new NotificationChannel(
                channelId,
                isSilent ? "CINEFLIX Silent Alerts" : "CINEFLIX Releases & Announcements",
                isSilent ? NotificationManager.IMPORTANCE_LOW : NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Movies, anime episodes, series releases and announcements");
        if (!isSilent) {
            channel.enableLights(true);
            channel.setLightColor(Color.parseColor("#EF4444"));
            channel.enableVibration(true);
        }
        nm.createNotificationChannel(channel);
    }

    private Bitmap downloadBoundedBitmap(String urlString) {
        HttpURLConnection conn = null;
        InputStream in = null;
        try {
            URL url = new URL(urlString);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(4500);
            conn.setReadTimeout(4500);
            conn.setDoInput(true);
            conn.connect();
            if (conn.getResponseCode() != HttpURLConnection.HTTP_OK) return null;
            in = conn.getInputStream();
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inPreferredConfig = Bitmap.Config.RGB_565;
            opts.inSampleSize = 1;
            Bitmap decoded = BitmapFactory.decodeStream(in, null, opts);
            if (decoded == null) return null;
            int maxWidth = 1024;
            if (decoded.getWidth() > maxWidth) {
                int newHeight = Math.round((decoded.getHeight() * (float) maxWidth) / decoded.getWidth());
                Bitmap scaled = Bitmap.createScaledBitmap(decoded, maxWidth, Math.max(1, newHeight), true);
                if (scaled != decoded) decoded.recycle();
                return scaled;
            }
            return decoded;
        } catch (Exception ignored) {
            return null;
        } finally {
            try {
                if (in != null) in.close();
            } catch (Exception ignored) {
            }
            if (conn != null) conn.disconnect();
        }
    }

    private static String nonEmpty(String value, String fallback) {
        if (value == null) return fallback != null ? fallback : "";
        String trimmed = value.trim();
        return trimmed.isEmpty() ? (fallback != null ? fallback : "") : trimmed;
    }
}
