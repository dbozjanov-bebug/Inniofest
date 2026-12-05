package kz.qorgan.android

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.text.Editable
import android.text.InputType
import android.text.TextWatcher
import android.util.TypedValue
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import kz.qorgan.core.CallCompanion
import kz.qorgan.core.CallCompanion.Level
import kz.qorgan.core.CallCompanion.Text

/**
 * The call companion: one question at a time with large buttons, so it can be used during a call or in a
 * hurry. Opened from the unknown-number notification (with the number, for the number check) or by hand.
 * Answers live in this screen's memory only and are gone when it closes.
 */
class CompanionActivity : Activity() {
    private val lang by lazy { CallGuardService.lang(this) }
    private val answers = linkedMapOf<String, Boolean>()
    private var index = 0
    private var stopShown = false
    private var number: String? = null
    private var fromCall = false
    private lateinit var body: LinearLayout

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        body = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(20), dp(24), dp(20), dp(32)) }
        setContentView(ScrollView(this).apply { setBackgroundColor(PAPER); addView(body) })
        take(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        answers.clear(); index = 0; stopShown = false
        take(intent)
    }

    private fun take(i: Intent?) {
        fromCall = i?.getBooleanExtra(CallGuardService.EXTRA_FROM_CALL, false) == true
        number = i?.getStringExtra(CallGuardService.EXTRA_NUMBER)
        render()
    }

    private fun render() {
        body.removeAllViews()
        body.addView(text(Text.title.pick(lang), 26f, INK, bold = true).heading())
        if (fromCall) body.addView(banner(Text.notifTitle.pick(lang)))
        body.addView(small(Text.private.pick(lang)))

        val qs = CallCompanion.QUESTIONS
        when {
            stopShown -> stopCard()
            index < qs.size -> questionCard(qs[index])
        }
        verdict()
        phrases()
        numberBox()
        body.addView(button(Text.ended.pick(lang), filled = false) { summary() })
    }

    private fun questionCard(q: CallCompanion.Question) {
        val n = Text.of.pick(lang).replace("{n}", "${index + 1}").replace("{m}", "${CallCompanion.QUESTIONS.size}")
        body.addView(small(n).apply { setPadding(0, dp(20), 0, 0) })
        body.addView(text(q.text.pick(lang), 22f, INK, bold = true).apply { setPadding(0, dp(8), 0, dp(12)) })
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        row.addView(bigButton(Text.yes.pick(lang), if (q.critical) DANGER else CAUTION) {
            answers[q.id] = true
            if (q.critical) stopShown = true else index++
            render()
        }, LinearLayout.LayoutParams(0, dp(64), 1f).apply { marginEnd = dp(8) })
        row.addView(bigButton(Text.no.pick(lang), INK) { answers[q.id] = false; index++; render() },
            LinearLayout.LayoutParams(0, dp(64), 1f).apply { marginStart = dp(8) })
        body.addView(row)
        if (index > 0) body.addView(button(Text.back.pick(lang), filled = false) { index--; render() })
    }

    private fun stopCard() {
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; setPadding(dp(20), dp(20), dp(20), dp(20))
            background = GradientDrawable().apply { setColor(DANGER); cornerRadius = dp(16).toFloat() }
        }
        box.addView(text(Text.stop.pick(lang), 30f, Color.WHITE, bold = true).heading())
        box.addView(text(Text.stopWhy.pick(lang), 17f, Color.WHITE))
        box.addView(button(Text.cont.pick(lang), filled = false) { stopShown = false; index++; render() }.apply { setTextColor(Color.WHITE) })
        body.addView(box, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(16) })
        box.announceForAccessibility(Text.stop.pick(lang))
    }

    private fun verdict() {
        val level = CallCompanion.level(answers)
        if (level == Level.START) return
        val (title, why) = Text.level(level)
        val color = when (level) { Level.DANGER -> DANGER; Level.CAUTION -> CAUTION; else -> CLEAR }
        body.addView(text(title.pick(lang), 20f, color, bold = true).heading().apply { setPadding(0, dp(20), 0, dp(4)) })
        body.addView(text(why.pick(lang), 16f, INK))
        if (level == Level.DANGER) body.addView(text(Text.help.pick(lang), 16f, INK))
    }

    private fun phrases() {
        body.addView(text(Text.say.pick(lang), 18f, INK, bold = true).heading().apply { setPadding(0, dp(24), 0, dp(4)) })
        Text.phrases.forEach { body.addView(text(it.pick(lang), 17f, INK)) }
    }

    private fun numberBox() {
        val out = text("", 15f, INK)
        fun update(v: String?) { out.text = Text.number(CallCompanion.numberNote(v).first, CallCompanion.numberNote(v).second, lang).orEmpty() }
        val input = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_PHONE
            hint = "+7 7__ ___ __ __"
            setText(number.orEmpty())
            addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) = Unit
                override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) = Unit
                override fun afterTextChanged(s: Editable?) = update(s?.toString())
            })
        }
        body.addView(input, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(20) })
        // A call with a hidden number arrives with a null handle; an empty field means "nothing typed yet".
        if (fromCall && number == null) out.text = Text.number(CallCompanion.NumberNote.HIDDEN, null, lang) else update(number)
        body.addView(out)
    }

    private fun summary() {
        body.removeAllViews()
        body.addView(text(Text.ended.pick(lang), 26f, INK, bold = true).heading())
        verdict()
        body.addView(button(Text.title.pick(lang)) { answers.clear(); index = 0; stopShown = false; fromCall = false; number = null; render() })
    }

    // ------------------------------------------------------------------ view helpers
    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    private fun text(s: String, sp: Float, color: Int, bold: Boolean = false) = TextView(this).apply {
        text = s; setTextColor(color); setTextSize(TypedValue.COMPLEX_UNIT_SP, sp)
        if (bold) setTypeface(typeface, Typeface.BOLD)
        setPadding(0, dp(4), 0, dp(4))
    }

    private fun small(s: String) = text(s, 14f, INK_SOFT)

    private fun TextView.heading() = apply { if (Build.VERSION.SDK_INT >= 28) isAccessibilityHeading = true }

    private fun banner(s: String) = text(s, 16f, Color.WHITE, bold = true).apply {
        setPadding(dp(14), dp(10), dp(14), dp(10))
        background = GradientDrawable().apply { setColor(INK); cornerRadius = dp(10).toFloat() }
    }

    private fun bigButton(label: String, color: Int, onClick: () -> Unit) = Button(this).apply {
        text = label; isAllCaps = false; setTextColor(Color.WHITE); setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f)
        background = GradientDrawable().apply { setColor(color); cornerRadius = dp(32).toFloat() }
        setOnClickListener { onClick() }
    }

    private fun button(label: String, filled: Boolean = true, onClick: () -> Unit) = Button(this).apply {
        text = label; isAllCaps = false; minHeight = dp(48)
        if (!filled) setBackgroundColor(Color.TRANSPARENT)
        setOnClickListener { onClick() }
    }

    private companion object {
        val INK = Color.parseColor("#192820"); val INK_SOFT = Color.parseColor("#5E6B63"); val PAPER = Color.parseColor("#F6F8F5")
        val DANGER = Color.parseColor("#A8322B"); val CAUTION = Color.parseColor("#8A5300"); val CLEAR = Color.parseColor("#176B50")
    }
}
