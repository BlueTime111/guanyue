package expo.modules.guanyuegallery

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
        put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/观阅")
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
