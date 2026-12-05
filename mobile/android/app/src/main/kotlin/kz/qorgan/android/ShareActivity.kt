package kz.qorgan.android

import android.app.Activity
import android.app.role.RoleManager
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import kz.qorgan.core.Analysis
import kz.qorgan.core.CallCompanion
import kz.qorgan.core.CheckOutcome
import kz.qorgan.core.Copy
import kz.qorgan.core.Lang
import kz.qorgan.core.QorganClient
import kz.qorgan.core.ShareParseResult
import kz.qorgan.core.ShareParser
import kz.qorgan.core.Verdict
import java.io.IOException
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * Receives ACTION_SEND from the system share sheet (text or a screenshot), sends it
 * to the QORGAN API anonymously with history off, and shows the verdict, reasons,
 * actions and official contacts. Launched from the home screen it offers a paste box.
 *
 * Shared content lives only in memory for the life of this screen.
 */
class ShareActivity : Activity() {
    private val io: ExecutorService = Executors.newSingleThreadExecutor()
    private val client by lazy { QorganClient(BuildConfig.API_BASE_URL) }
    private val lang by lazy {
        Lang.fromLocale(if (Build.VERSION.SDK_INT >= 24) resources.configuration.locales[0].language else null)
    }
    private lateinit var body: LinearLayout

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        body = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(20), dp(24), dp(20), dp(32)) }
        setContentView(ScrollView(this).apply { setBackgroundColor(PAPER); addView(body) })
        handle(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    override fun onDestroy() {
        io.shutdownNow()
        super.onDestroy()
    }

    private fun handle(intent: Intent?) {
        if (intent?.action != Intent.ACTION_SEND) return showPasteBox()
        val type = intent.type.orEmpty()
        if (type.startsWith("text/")) {
            run(ShareParser.fromText(intent.getStringExtra(Intent.EXTRA_TEXT), intent.getStringExtra(Intent.EXTRA_SUBJECT)))
            return
        }
        val uri = streamUri(intent) ?: return run(ShareParseResult.Rejected(ShareParseResult.Reason.EMPTY))
        showBusy()
        io.execute {
            val parsed = readImage(uri, contentResolver.getType(uri) ?: type)
            runOnUiThread { run(parsed) }
        }
    }

    @Suppress("DEPRECATION")
    private fun streamUri(intent: Intent): Uri? =
        if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        else intent.getParcelableExtra(Intent.EXTRA_STREAM)

    /** Reads at most MAX_IMAGE_BYTES + 1 so an oversized file is rejected without loading all of it. */
    private fun readImage(uri: Uri, mime: String): ShareParseResult = try {
        val bytes = contentResolver.openInputStream(uri)?.use { input ->
            val limit = ShareParser.MAX_IMAGE_BYTES + 1
            val buf = ByteArray(limit)
            var n = 0
            while (n < limit) { val r = input.read(buf, n, limit - n); if (r < 0) break; n += r }
            buf.copyOf(n)
        }
        ShareParser.fromImage(bytes, mime)
    } catch (e: IOException) {
        ShareParseResult.Rejected(ShareParseResult.Reason.EMPTY)
    } catch (e: SecurityException) {
        ShareParseResult.Rejected(ShareParseResult.Reason.EMPTY)
    }

    private fun run(parsed: ShareParseResult) {
        when (parsed) {
            is ShareParseResult.Rejected -> showError(Copy.error(parsed.reason.name, lang))
            is ShareParseResult.Ok -> {
                showBusy()
                io.execute {
                    val outcome = client.check(parsed.payload, lang)  // the share sheet does not say which app it came from
                    runOnUiThread {
                        if (isFinishing || isDestroyed) return@runOnUiThread
                        when (outcome) {
                            is CheckOutcome.Done -> showResult(outcome.analysis, parsed.truncated)
                            is CheckOutcome.Failed -> showError(Copy.error(outcome.code, lang))
                        }
                    }
                }
            }
        }
    }

    // ------------------------------------------------------------------ screens
    private fun showPasteBox() {
        body.removeAllViews()
        body.addView(title(getString(R.string.app_name), INK))
        val input = EditText(this).apply {
            hint = getString(R.string.paste_hint)
            minLines = 5; gravity = Gravity.TOP
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
        }
        body.addView(input)
        body.addView(button(getString(R.string.check)) { run(ShareParser.fromText(input.text?.toString())) })
        body.addView(small(getString(R.string.privacy_line)))
        companionSection()
    }

    // ------------------------------------------------------------------ call companion
    private fun companionSection() {
        val t = CallCompanion.Text
        body.addView(heading(t.title.pick(lang)))
        body.addView(button(t.open.pick(lang)) { startActivity(Intent(this, CompanionActivity::class.java)) })
        if (Build.VERSION.SDK_INT < 29) return body.addView(small(t.unsupported.pick(lang)))
        val roles = getSystemService(RoleManager::class.java)
        if (roles == null || !roles.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING)) return body.addView(small(t.unsupported.pick(lang)))
        if (roles.isRoleHeld(RoleManager.ROLE_CALL_SCREENING) && CallGuardService.canNotify(this)) {
            body.addView(small(t.enabled.pick(lang)))
            return
        }
        body.addView(small(t.enableWhy.pick(lang)))
        body.addView(button(t.enable.pick(lang)) { enableCompanion(roles) })
    }

    private fun enableCompanion(roles: RoleManager) {
        // Notifications first (Android 13+), then the screening role; each is a system dialog the user answers.
        if (!CallGuardService.canNotify(this) && Build.VERSION.SDK_INT >= 33) {
            requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), REQ_NOTIFY)
            return
        }
        if (!roles.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)) {
            @Suppress("DEPRECATION")
            startActivityForResult(roles.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING), REQ_ROLE)
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_NOTIFY && CallGuardService.canNotify(this) && Build.VERSION.SDK_INT >= 29) {
            getSystemService(RoleManager::class.java)?.let { enableCompanion(it) }
        } else showPasteBox()
    }

    @Deprecated("Activity result API is not used in this dependency-free activity")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_ROLE) showPasteBox()
    }

    private fun showBusy() {
        body.removeAllViews()
        body.addView(text(getString(R.string.checking), 18f, INK_SOFT))
    }

    private fun showError(message: String) {
        body.removeAllViews()
        body.addView(text(message, 17f, INK).apply { contentDescription = message })
        body.addView(button(getString(R.string.check_again)) { showPasteBox() })
    }

    private fun showResult(a: Analysis, truncated: Boolean) {
        body.removeAllViews()
        val (fg, bg) = when (a.verdict) {
            Verdict.DANGEROUS -> DANGER to DANGER_SOFT
            Verdict.SUSPICIOUS -> CAUTION to CAUTION_SOFT
            Verdict.NO_OBVIOUS_THREAT_INDICATORS -> CLEAR to CLEAR_SOFT
            Verdict.INSUFFICIENT_INFORMATION -> UNKNOWN to UNKNOWN_SOFT
        }
        val band = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; setBackgroundColor(bg); setPadding(dp(16), dp(16), dp(16), dp(16))
        }
        band.addView(title(Copy.headline(a.verdict, lang), fg))
        a.categoryLabel?.let { band.addView(text(it, 17f, INK)) }
        band.addView(small(a.uncertainty.text))
        band.addView(small("${a.riskIndex}/100 — ${Copy.riskNote(lang)}"))
        if (a.verdict == Verdict.NO_OBVIOUS_THREAT_INDICATORS) band.addView(text(Copy.noKnownSignsCaveat(lang), 15f, INK))
        body.addView(band)
        if (truncated) body.addView(small(Copy.truncated(lang)))

        if (a.reasons.isNotEmpty()) {
            body.addView(heading(getString(R.string.why)))
            a.reasons.forEachIndexed { i, r ->
                body.addView(text("${i + 1}. ${r.title}", 16f, INK, bold = true))
                if (r.why.isNotBlank()) body.addView(small(r.why))
            }
        }
        if (a.actions.isNotEmpty()) {
            body.addView(heading(getString(R.string.what_to_do)))
            a.actions.forEachIndexed { i, s -> body.addView(text("${i + 1}. $s", 16f, INK)) }
        }
        val contacts = a.contacts.filter { it.kind != "instruction" || it.purpose.pick(lang).isNotBlank() }
        if (contacts.isNotEmpty()) {
            body.addView(heading(getString(R.string.contacts)))
            for (c in contacts) {
                val value = if (c.kind == "instruction") "" else " ${c.value}"
                body.addView(text(c.organization.pick(lang) + value, 16f, INK, bold = true))
                body.addView(small(c.purpose.pick(lang)))
                if (c.sourceUrl.isNotBlank()) body.addView(small("${getString(R.string.source)}: ${c.sourceUrl}"))
            }
        }
        body.addView(button(getString(R.string.check_again)) { showPasteBox() })
        body.addView(small(getString(R.string.privacy_line)))
    }

    // ------------------------------------------------------------------ view helpers
    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    private fun text(s: String, sp: Float, color: Int, bold: Boolean = false) = TextView(this).apply {
        text = s; setTextColor(color); setTextSize(TypedValue.COMPLEX_UNIT_SP, sp)
        if (bold) setTypeface(typeface, Typeface.BOLD)
        setPadding(0, dp(4), 0, dp(4))
    }

    private fun title(s: String, color: Int) = text(s, 26f, color, bold = true).apply {
        accessibilityHeading()
    }

    private fun heading(s: String) = text(s, 19f, INK, bold = true).apply {
        setPadding(0, dp(20), 0, dp(4)); accessibilityHeading()
    }

    private fun small(s: String) = text(s, 14f, INK_SOFT)

    private fun TextView.accessibilityHeading() {
        if (Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true
    }

    private fun button(label: String, onClick: () -> Unit) = Button(this).apply {
        text = label; isAllCaps = false; minHeight = dp(48)
        setOnClickListener(View.OnClickListener { onClick() })
    }

    private companion object {
        const val REQ_NOTIFY = 41; const val REQ_ROLE = 42
        val INK = Color.parseColor("#14313A"); val INK_SOFT = Color.parseColor("#3D5862"); val PAPER = Color.parseColor("#EDF1EF")
        val DANGER = Color.parseColor("#A52A21"); val CAUTION = Color.parseColor("#8A5D0C")
        val CLEAR = Color.parseColor("#2F6B5E"); val UNKNOWN = Color.parseColor("#5A6670")
        val DANGER_SOFT = Color.parseColor("#F6E1DE"); val CAUTION_SOFT = Color.parseColor("#F7ECD4")
        val CLEAR_SOFT = Color.parseColor("#DCEBE6"); val UNKNOWN_SOFT = Color.parseColor("#E3E7EA")
    }
}
