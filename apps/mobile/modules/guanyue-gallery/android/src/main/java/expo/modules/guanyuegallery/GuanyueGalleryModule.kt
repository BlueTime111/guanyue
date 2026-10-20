package expo.modules.guanyuegallery

import android.content.ContentUris
import android.content.ContentValues
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileInputStream
import java.io.InputStream

class GuanyueGalleryModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GuanyueGallery")

    AsyncFunction("saveToGallery") { fileUri: String, fileName: String ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
        throw CodedException("保存到相册需要 Android 10")
      }
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val resolver = context.contentResolver
      val values = ContentValues().apply {
        put(MediaStore.Images.Media.DISPLAY_NAME, fileName)
        put(MediaStore.Images.Media.MIME_TYPE, "image/png")
        put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/回首")
        put(MediaStore.Images.Media.IS_PENDING, 1)
      }
      val item = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
        ?: throw CodedException("没有写入相册")
      try {
        resolver.openOutputStream(item)?.use { output ->
          openSource(context, fileUri).use { input -> input.copyTo(output) }
        } ?: throw CodedException("没有写入相册")
        val done = ContentValues().apply {
          put(MediaStore.Images.Media.IS_PENDING, 0)
        }
        if (resolver.update(item, done, null, null) != 1) {
          throw CodedException("没有写入相册")
        }
      } catch (error: Exception) {
        resolver.delete(item, null, null)
        throw error
      }
    }

    // 首次启动调用。只搬本 App 自己写入的图。单张失败就留在原处，不弹权限框。
    AsyncFunction("migrateOwnedAlbum") {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return@AsyncFunction null
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val resolver = context.contentResolver
      val collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI
      val selection = "${MediaStore.MediaColumns.RELATIVE_PATH} LIKE ? AND ${MediaStore.MediaColumns.OWNER_PACKAGE_NAME} = ? AND ${MediaStore.MediaColumns.IS_PENDING} = 0"
      val args = arrayOf("Pictures/观阅/%", context.packageName)
      val cursor = resolver.query(collection, arrayOf(MediaStore.Images.Media._ID), selection, args, null)
        ?: throw CodedException("没有读到相册")
      var stuck = false
      cursor.use {
        val idColumn = it.getColumnIndexOrThrow(MediaStore.Images.Media._ID)
        while (it.moveToNext()) {
          val item = ContentUris.withAppendedId(collection, it.getLong(idColumn))
          try {
            val values = ContentValues().apply {
              put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/回首")
            }
            if (resolver.update(item, values, null, null) != 1) stuck = true
          } catch (_: Exception) {
            // 这一张留在 Pictures/观阅，继续搬后面的。不弹权限框。
            stuck = true
          }
        }
      }
      if (stuck) throw CodedException("有图片没有搬完")
    }
  }

  private fun openSource(context: android.content.Context, fileUri: String): InputStream {
    val parsed = Uri.parse(fileUri)
    if (parsed.scheme == null || parsed.scheme == "file") {
      val path = parsed.path ?: throw CodedException("无法打开分享图")
      return FileInputStream(File(path))
    }
    return context.contentResolver.openInputStream(parsed) ?: throw CodedException("无法打开分享图")
  }
}
