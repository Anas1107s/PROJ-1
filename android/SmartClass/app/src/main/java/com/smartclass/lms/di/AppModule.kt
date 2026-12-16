package com.smartclass.lms.di

import android.content.Context
import androidx.room.Room
import com.smartclass.lms.BuildConfig
import com.smartclass.lms.data.api.AuthInterceptor
import com.smartclass.lms.data.api.SecureChannelInterceptor
import com.smartclass.lms.data.api.SmartClassApi
import com.smartclass.lms.data.api.TokenAuthenticator
import com.smartclass.lms.data.security.SecureTransportManager
import com.smartclass.lms.data.db.SmartClassDatabase
import com.smartclass.lms.data.db.dao.*
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.util.concurrent.TimeUnit
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object AppModule {

    @Provides
    @Singleton
    fun provideJson(): Json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        coerceInputValues = true
    }

    @Provides
    @Singleton
    fun provideOkHttpClient(
        authInterceptor: AuthInterceptor,
        secureChannelInterceptor: SecureChannelInterceptor,
        secureTransportManager: SecureTransportManager,
        tokenAuthenticator: TokenAuthenticator
    ): OkHttpClient {
        val builder = secureTransportManager.buildHardenedBaseClientBuilder()
            .addInterceptor(authInterceptor)
            .addInterceptor(secureChannelInterceptor)
            .authenticator(tokenAuthenticator)

        if (BuildConfig.DEBUG) {
            val logging = HttpLoggingInterceptor().apply {
                // Safe logging: NEVER log Authorization header, cookies, or E2EE signatures
                level = HttpLoggingInterceptor.Level.BASIC
                redactHeader("Authorization")
                redactHeader("Cookie")
                redactHeader("X-SmartClass-Signature")
                redactHeader("X-SmartClass-Session")
            }
            builder.addInterceptor(logging)
        }
        return builder.build()
    }

    @Provides
    @Singleton
    fun provideRetrofit(client: OkHttpClient, json: Json): Retrofit {
        return Retrofit.Builder()
            .baseUrl(BuildConfig.API_BASE_URL)
            .client(client)
            .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
            .build()
    }

    @Provides
    @Singleton
    fun provideSmartClassApi(retrofit: Retrofit): SmartClassApi =
        retrofit.create(SmartClassApi::class.java)

    @Provides
    @Singleton
    fun provideDatabase(@ApplicationContext context: Context): SmartClassDatabase {
        return Room.databaseBuilder(
            context,
            SmartClassDatabase::class.java,
            "smartclass.db"
        ).fallbackToDestructiveMigration().build()
    }

    @Provides fun provideCourseDao(db: SmartClassDatabase): CourseDao = db.courseDao()
    @Provides fun provideAnnouncementDao(db: SmartClassDatabase): AnnouncementDao = db.announcementDao()
    @Provides fun provideClassworkDao(db: SmartClassDatabase): ClassworkDao = db.classworkDao()
    @Provides fun provideSubmissionDraftDao(db: SmartClassDatabase): SubmissionDraftDao = db.submissionDraftDao()
    @Provides fun provideExamDraftDao(db: SmartClassDatabase): ExamDraftDao = db.examDraftDao()
    @Provides fun provideNotificationDao(db: SmartClassDatabase): NotificationDao = db.notificationDao()
}
