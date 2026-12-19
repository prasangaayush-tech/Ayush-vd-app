package com.apayush.ayushvd;

import android.app.Application;
import android.util.Log;
import com.yausername.ffmpeg.FFmpeg;
import com.yausername.youtubedl_android.YoutubeDL;
import com.yausername.youtubedl_android.YoutubeDLException;

public class AyushApplication extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        try {
            YoutubeDL.getInstance().init(this);
            FFmpeg.getInstance().init(this);
        } catch (YoutubeDLException e) {
            Log.e("AyushApplication", "Failed to initialize on-device media engine", e);
        }
    }
}
