package pt.studyforge.mobile

import android.content.Context
import android.app.ActivityManager
import android.os.StatFs
import android.webkit.JavascriptInterface
import android.webkit.WebView
import dev.ffmpegkit.llama.Llama
import dev.ffmpegkit.llama.LlamaConfig
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.atomic.AtomicBoolean

class LocalAiBridge(private val context: Context, private val webView: WebView) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val modelDir = File(context.filesDir, "local-ai").apply { mkdirs() }
    init { File(modelDir, "Qwen3-1.7B-Q4_K_M.gguf").delete() }
    private val modelFile = File(modelDir, "Qwen2.5-0.5B-Instruct-Q4_K_M.gguf")
    private val busyDownloading = AtomicBoolean(false)
    @Volatile private var downloadProgress = 0
    @Volatile private var downloadStatus = ""

    companion object {
        const val MODEL_URL = "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5d/qwen2.5-0.5b-instruct-q4_k_m.gguf"
    }

    @JavascriptInterface fun status(): String {
        val activityManager = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val memoryInfo = ActivityManager.MemoryInfo()
        activityManager.getMemoryInfo(memoryInfo)
        val freeStorage = StatFs(modelDir.absolutePath).availableBytes
        return JSONObject().put("installed", modelFile.exists() && modelFile.length() > 350_000_000L)
            .put("downloading", busyDownloading.get()).put("progress", downloadProgress)
            .put("status", downloadStatus).put("sizeBytes", if (modelFile.exists()) modelFile.length() else 0)
            .put("totalRamMb", memoryInfo.totalMem / (1024 * 1024)).put("availableRamMb", memoryInfo.availMem / (1024 * 1024)).put("freeStorageMb", freeStorage / (1024 * 1024)).toString()
    }

    @JavascriptInterface fun startDownload(): Boolean {
        if (modelFile.exists() && modelFile.length() > 350_000_000L) return false
        if (StatFs(modelDir.absolutePath).availableBytes < 800_000_000L) {
            downloadStatus = "Liberta pelo menos 800 MB de espaço antes de descarregar o modelo."; publishProgress(downloadProgress, downloadStatus); return false
        }
        if (!busyDownloading.compareAndSet(false, true)) return false
        downloadProgress = 0
        downloadStatus = "A iniciar transferência…"
        scope.launch {
            var conn: HttpURLConnection? = null
            val temp = File(modelDir, modelFile.name + ".download")
            try {
                conn = (URL(MODEL_URL).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 20000; readTimeout = 45000; instanceFollowRedirects = true; requestMethod = "GET"
                }
                conn.connect()
                if (conn.responseCode !in 200..299) throw Exception("HTTP ${conn.responseCode}")
                val total = conn.contentLengthLong
                conn.inputStream.use { input -> FileOutputStream(temp).use { output ->
                    val buffer = ByteArray(1024 * 1024); var count = 0L
                    while (true) {
                        val read = input.read(buffer)
                        if (read == -1) break
                        output.write(buffer, 0, read); count += read
                        if (total > 0) downloadProgress = ((count * 100) / total).toInt().coerceIn(0, 100)
                        downloadStatus = if (total > 0) "A descarregar o modelo: $downloadProgress%" else "A descarregar o modelo…"
                        if (downloadProgress % 4 == 0) publishProgress(downloadProgress, downloadStatus)
                    }
                    output.flush()
                } }
                if (temp.length() < 350_000_000L) throw Exception("O ficheiro descarregado é demasiado pequeno ou incompleto.")
                temp.inputStream().use { input ->
                    val header = ByteArray(4)
                    if (input.read(header) != 4 || String(header, Charsets.US_ASCII) != "GGUF") throw Exception("O ficheiro não é um modelo GGUF válido.")
                }
                if (modelFile.exists()) modelFile.delete()
                if (!temp.renameTo(modelFile)) throw Exception("Não foi possível guardar o modelo.")
                downloadProgress = 100; downloadStatus = "Modelo instalado! Pode usar a IA offline."
                publishProgress(100, downloadStatus)
            } catch (e: Exception) {
                temp.delete(); downloadStatus = "Falha no download: ${e.message ?: "erro desconhecido"}"
                publishProgress(downloadProgress, downloadStatus)
            } finally {
                conn?.disconnect(); busyDownloading.set(false)
            }
        }
        return true
    }


    @JavascriptInterface fun generate(prompt: String, systemPrompt: String, callbackId: String) {
        if (!modelFile.exists() || modelFile.length() < 350_000_000L) {
            sendResult(callbackId, "", "O modelo local ainda não está instalado."); return
        }
        scope.launch {
            try {
                val model = Llama.loadModel(modelFile.absolutePath, LlamaConfig(contextSize = 2048, threads = 2))
                try {
                    val result = Llama.complete(model, prompt, systemPrompt, maxTokens = 300)
                    sendResult(callbackId, result.text, "")
                } finally { Llama.releaseModel(model) }
            } catch (e: Throwable) {
                sendResult(callbackId, "", e.message ?: "Falha na inferência local.")
            }
        }
    }


    private fun publishProgress(percent: Int, message: String) {
        val safe = JSONObject.quote(message)
        webView.post { webView.evaluateJavascript("window.onLocalAIProgress && window.onLocalAIProgress($percent, $safe);", null) }
    }
    private fun sendResult(id: String, text: String, error: String) {
        val safeId = JSONObject.quote(id); val safeText = JSONObject.quote(text); val safeError = JSONObject.quote(error)
        webView.post { webView.evaluateJavascript("window.onLocalAIResult && window.onLocalAIResult($safeId, $safeText, $safeError);", null) }
    }
}
