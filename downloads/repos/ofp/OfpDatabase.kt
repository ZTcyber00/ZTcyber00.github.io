package com.ofp.muzik.data.local.database

import androidx.room.Database
import androidx.room.RoomDatabase
import com.ofp.muzik.data.local.database.dao.FavoriteDao
import com.ofp.muzik.data.local.database.dao.LyricsDao
import com.ofp.muzik.data.local.database.dao.PlayHistoryDao
import com.ofp.muzik.data.local.database.dao.PlaylistDao
import com.ofp.muzik.data.local.database.dao.SongDao
import com.ofp.muzik.data.local.database.entity.FavoriteEntity
import com.ofp.muzik.data.local.database.entity.LibrarySortOrderEntity
import com.ofp.muzik.data.local.database.entity.LyricsEntity
import com.ofp.muzik.data.local.database.entity.PlayHistoryEntity
import com.ofp.muzik.data.local.database.entity.PlaylistEntity
import com.ofp.muzik.data.local.database.entity.PlaylistSongCrossRef
import com.ofp.muzik.data.local.database.entity.SongEntity

@Database(
    entities = [
        SongEntity::class,
        FavoriteEntity::class,
        PlayHistoryEntity::class,
        PlaylistEntity::class,
        PlaylistSongCrossRef::class,
        LibrarySortOrderEntity::class,
        LyricsEntity::class
    ],
    version = 8,
    exportSchema = true
)
abstract class OfpDatabase : RoomDatabase() {
    abstract fun songDao(): SongDao
    abstract fun favoriteDao(): FavoriteDao
    abstract fun playHistoryDao(): PlayHistoryDao
    abstract fun playlistDao(): PlaylistDao
    abstract fun lyricsDao(): LyricsDao
}
