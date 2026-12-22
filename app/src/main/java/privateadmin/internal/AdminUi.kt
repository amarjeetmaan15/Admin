package privateadmin.internal

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.Spinner
import android.widget.Switch
import android.widget.TextView

object AdminPalette {
    val CANVAS = 0xFFF5F7FA.toInt()
    val SURFACE = 0xFFFFFFFF.toInt()
    val BORDER = 0xFFE0E6ED.toInt()
    val BORDER_ALT = 0xFFDFE6EF.toInt()
    val BORDER_WARM = 0xFFE6DFD4.toInt()
    val SAND_BG = 0xFFF7F4EE.toInt()
    val DIVIDER = 0xFFEDF1F5.toInt()
    val INPUT_BORDER = 0xFFD4DCE6.toInt()

    val TEXT_PRIMARY = 0xFF161B22.toInt()
    val TEXT_SECONDARY = 0xFF535E6E.toInt()
    val TEXT_MUTED = 0xFF64748B.toInt()
    val TEXT_HINT = 0xFF7B8798.toInt()
    val TEXT_BODY = 0xFF334155.toInt()

    val BRAND_950 = 0xFF0C2038.toInt()
    val BRAND_900 = 0xFF153456.toInt()
    val BRAND_700 = 0xFF245B8F.toInt()
    val BRAND_600 = 0xFF2563A8.toInt()
    val BRAND_100 = 0xFFDCE9F8.toInt()
    val BRAND_50 = 0xFFEAF2FB.toInt()
    val BRAND_BORDER = 0xFFC8D9EC.toInt()

    val STOP_START = 0xFF137A55.toInt()
    val STOP_MID = 0xFF255589.toInt()
    val STOP_END = 0xFFE05A1E.toInt()
    val TIMELINE_LINE = 0xFFD5CBBF.toInt()

    val DANGER = 0xFFB42318.toInt()
    val DANGER_BG = 0xFFFFF1EE.toInt()
    val DANGER_BORDER = 0xFFF2C7C1.toInt()

    val WARN_BG = 0xFFFFF8EB.toInt()
    val WARN_BORDER = 0xFFF3D7A4.toInt()
    val WARN_TEXT = 0xFF8A4B08.toInt()

    val ORANGE_BG = 0xFFFFF7ED.toInt()
    val ALERT_BG = 0xFFFFE7E5.toInt()
    val ALERT_BORDER = 0xFFF1AAA4.toInt()

    val SUCCESS_BG = 0xFFEEF9F3.toInt()
    val SUCCESS_BORDER = 0xFFB6DFCD.toInt()
    val SUCCESS_TEXT = 0xFF0E5E41.toInt()

    val TILE_SYNC = 0xFF2463A6.toInt()
    val TILE_ROUTES = 0xFF147D75.toInt()
    val TILE_FIND = 0xFF2563A8.toInt()
    val TILE_STOPS = 0xFF3973B9.toInt()
    val TILE_RECYCLE = 0xFF5A677C.toInt()
    val TILE_REVIEW = 0xFF734E96.toInt()
    val TILE_DIRECTORY = 0xFF167F91.toInt()
    val TILE_HISTORY = 0xFFA6602E.toInt()
    val TILE_ERRORS = 0xFFB42318.toInt()
    val TILE_ADD_ROUTE = 0xFF137A55.toInt()
    val TILE_CORRECT = 0xFF277B9B.toInt()
    val TILE_ADD_STOP = 0xFF4B7C4A.toInt()
}

enum class AdminIcon {
    SYNC, LIST, SEARCH, PIN, TRASH, CLIPBOARD, BUS, HISTORY, ALERT, PLUS, EDIT, CHEVRON_RIGHT, CLOCK, BACK
}

class AdminIconView(
    context: Context,
    private val icon: AdminIcon,
    private val tintColor: Int
) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = tintColor
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = tintColor
        style = Paint.Style.FILL
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        val size = minOf(w, h)
        if (size <= 0f) return
        val ox = (w - size) / 2f
        val oy = (h - size) / 2f
        val s = size / 24f
        paint.strokeWidth = 2.0f * s
        paint.color = tintColor
        fillPaint.color = tintColor

        canvas.save()
        canvas.translate(ox, oy)
        when (icon) {
            AdminIcon.SYNC -> {
                val rect = RectF(4f * s, 4f * s, 20f * s, 20f * s)
                canvas.drawArc(rect, -25f, 150f, false, paint)
                canvas.drawArc(rect, 155f, 150f, false, paint)
                val p1 = Path().apply {
                    moveTo(19f * s, 5f * s); lineTo(19.5f * s, 9.5f * s); lineTo(15f * s, 9.5f * s)
                }
                val p2 = Path().apply {
                    moveTo(5f * s, 19f * s); lineTo(4.5f * s, 14.5f * s); lineTo(9f * s, 14.5f * s)
                }
                canvas.drawPath(p1, paint)
                canvas.drawPath(p2, paint)
            }
            AdminIcon.LIST -> {
                for (y in listOf(7f, 12f, 17f)) {
                    canvas.drawCircle(5f * s, y * s, 1.15f * s, fillPaint)
                    canvas.drawLine(9f * s, y * s, 19.5f * s, y * s, paint)
                }
            }
            AdminIcon.SEARCH -> {
                canvas.drawCircle(11f * s, 11f * s, 6.5f * s, paint)
                canvas.drawLine(16f * s, 16f * s, 20.5f * s, 20.5f * s, paint)
            }
            AdminIcon.PIN -> {
                val path = Path().apply {
                    moveTo(12f * s, 21f * s)
                    cubicTo(12f * s, 21f * s, 5.5f * s, 14.8f * s, 5.5f * s, 9.8f * s)
                    cubicTo(5.5f * s, 6.0f * s, 8.4f * s, 3.2f * s, 12f * s, 3.2f * s)
                    cubicTo(15.6f * s, 3.2f * s, 18.5f * s, 6.0f * s, 18.5f * s, 9.8f * s)
                    cubicTo(18.5f * s, 14.8f * s, 12f * s, 21f * s, 12f * s, 21f * s)
                    close()
                }
                canvas.drawPath(path, paint)
                canvas.drawCircle(12f * s, 9.8f * s, 2.5f * s, paint)
            }
            AdminIcon.TRASH -> {
                canvas.drawLine(4.5f * s, 7f * s, 19.5f * s, 7f * s, paint)
                canvas.drawLine(9.5f * s, 4f * s, 14.5f * s, 4f * s, paint)
                val body = Path().apply {
                    moveTo(6.5f * s, 7f * s); lineTo(7.5f * s, 19.5f * s)
                    lineTo(16.5f * s, 19.5f * s); lineTo(17.5f * s, 7f * s)
                }
                canvas.drawPath(body, paint)
                canvas.drawLine(10.3f * s, 11f * s, 10.3f * s, 16f * s, paint)
                canvas.drawLine(13.7f * s, 11f * s, 13.7f * s, 16f * s, paint)
            }
            AdminIcon.CLIPBOARD -> {
                canvas.drawRoundRect(RectF(5.5f * s, 5.5f * s, 18.5f * s, 20.5f * s), 2f * s, 2f * s, paint)
                canvas.drawRoundRect(RectF(9f * s, 3.2f * s, 15f * s, 6.8f * s), 1.2f * s, 1.2f * s, paint)
                val check = Path().apply {
                    moveTo(8.8f * s, 13.5f * s); lineTo(11f * s, 15.8f * s); lineTo(15.5f * s, 10.8f * s)
                }
                canvas.drawPath(check, paint)
            }
            AdminIcon.BUS -> {
                canvas.drawRoundRect(RectF(5f * s, 4f * s, 19f * s, 18f * s), 2.5f * s, 2.5f * s, paint)
                canvas.drawLine(5f * s, 11f * s, 19f * s, 11f * s, paint)
                canvas.drawCircle(8.5f * s, 14.5f * s, 1.1f * s, fillPaint)
                canvas.drawCircle(15.5f * s, 14.5f * s, 1.1f * s, fillPaint)
                canvas.drawLine(7.5f * s, 18f * s, 7.5f * s, 20.5f * s, paint)
                canvas.drawLine(16.5f * s, 18f * s, 16.5f * s, 20.5f * s, paint)
            }
            AdminIcon.HISTORY -> {
                val rect = RectF(4.5f * s, 4.5f * s, 19.5f * s, 19.5f * s)
                canvas.drawArc(rect, -120f, 300f, false, paint)
                val arrow = Path().apply {
                    moveTo(4.5f * s, 4.5f * s); lineTo(4.5f * s, 9.2f * s); lineTo(9.2f * s, 9.2f * s)
                }
                canvas.drawPath(arrow, paint)
                canvas.drawLine(12f * s, 8.2f * s, 12f * s, 12.4f * s, paint)
                canvas.drawLine(12f * s, 12.4f * s, 15.2f * s, 14.2f * s, paint)
            }
            AdminIcon.ALERT -> {
                val tri = Path().apply {
                    moveTo(12f * s, 4f * s); lineTo(20.5f * s, 19f * s); lineTo(3.5f * s, 19f * s); close()
                }
                canvas.drawPath(tri, paint)
                canvas.drawLine(12f * s, 9.8f * s, 12f * s, 14f * s, paint)
                canvas.drawCircle(12f * s, 16.5f * s, 1.0f * s, fillPaint)
            }
            AdminIcon.PLUS -> {
                canvas.drawCircle(12f * s, 12f * s, 8f * s, paint)
                canvas.drawLine(12f * s, 8.5f * s, 12f * s, 15.5f * s, paint)
                canvas.drawLine(8.5f * s, 12f * s, 15.5f * s, 12f * s, paint)
            }
            AdminIcon.EDIT -> {
                val pencil = Path().apply {
                    moveTo(14.5f * s, 5.5f * s); lineTo(18.5f * s, 9.5f * s)
                    lineTo(9f * s, 19f * s); lineTo(5f * s, 19f * s); lineTo(5f * s, 15f * s); close()
                }
                canvas.drawPath(pencil, paint)
            }
            AdminIcon.CHEVRON_RIGHT -> {
                val chevron = Path().apply {
                    moveTo(9.5f * s, 6f * s); lineTo(15.5f * s, 12f * s); lineTo(9.5f * s, 18f * s)
                }
                canvas.drawPath(chevron, paint)
            }
            AdminIcon.CLOCK -> {
                canvas.drawCircle(12f * s, 12f * s, 8.5f * s, paint)
                canvas.drawLine(12f * s, 7.2f * s, 12f * s, 12.2f * s, paint)
                canvas.drawLine(12f * s, 12.2f * s, 15.8f * s, 14.2f * s, paint)
            }
            AdminIcon.BACK -> {
                val chevron = Path().apply {
                    moveTo(14.5f * s, 6f * s); lineTo(8.5f * s, 12f * s); lineTo(14.5f * s, 18f * s)
                }
                canvas.drawPath(chevron, paint)
            }
        }
        canvas.restore()
    }
}

object AdminUi {
    fun dp(ctx: Context, value: Int): Int = (value * ctx.resources.displayMetrics.density + 0.5f).toInt()

    fun roundedBg(color: Int, radiusDp: Float, strokeColor: Int = Color.TRANSPARENT, strokeWidthPx: Int = 0, ctx: Context): GradientDrawable =
        GradientDrawable().apply {
            setColor(color)
            cornerRadius = radiusDp * ctx.resources.displayMetrics.density
            if (strokeWidthPx > 0) setStroke(strokeWidthPx, strokeColor)
        }

    fun rippleBg(
        ctx: Context,
        fillColor: Int,
        radiusDp: Float = 12f,
        strokeColor: Int = Color.TRANSPARENT,
        strokeDp: Int = 0,
        rippleColor: Int = 0x22000000
    ): RippleDrawable {
        val base = roundedBg(fillColor, radiusDp, strokeColor, if (strokeDp > 0) dp(ctx, strokeDp) else 0, ctx)
        val mask = roundedBg(Color.WHITE, radiusDp, ctx = ctx)
        return RippleDrawable(ColorStateList.valueOf(rippleColor), base, mask)
    }

    fun label(
        ctx: Context,
        textStr: String,
        sizeSp: Float = 14f,
        color: Int = AdminPalette.TEXT_PRIMARY,
        bold: Boolean = false,
        mono: Boolean = false,
        tabular: Boolean = false
    ): TextView = TextView(ctx).apply {
        text = textStr
        textSize = sizeSp
        setTextColor(color)
        typeface = when {
            mono -> if (bold) Typeface.create(Typeface.MONOSPACE, Typeface.BOLD) else Typeface.MONOSPACE
            bold -> Typeface.create("sans-serif-medium", Typeface.BOLD)
            else -> Typeface.DEFAULT
        }
        if (tabular || mono) fontFeatureSettings = "tnum"
    }

    fun card(ctx: Context, paddingDp: Int = 16, bgColor: Int = AdminPalette.SURFACE, borderColor: Int = AdminPalette.BORDER, radiusDp: Float = 16f): LinearLayout =
        LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            val p = dp(ctx, paddingDp)
            setPadding(p, p, p, p)
            background = roundedBg(bgColor, radiusDp, borderColor, dp(ctx, 1), ctx)
        }

    fun hairline(ctx: Context, color: Int = AdminPalette.DIVIDER): View =
        View(ctx).apply {
            setBackgroundColor(color)
            layoutParams = LinearLayout.LayoutParams(-1, dp(ctx, 1))
        }

    fun primaryButton(ctx: Context, textStr: String, compact: Boolean = false, onClick: () -> Unit): Button =
        Button(ctx).apply {
            text = textStr
            isAllCaps = false
            textSize = if (compact) 12.5f else 14f
            minHeight = dp(ctx, if (compact) 38 else 46)
            minimumHeight = minHeight
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            setPadding(dp(ctx, if (compact) 14 else 18), dp(ctx, if (compact) 6 else 10), dp(ctx, if (compact) 14 else 18), dp(ctx, if (compact) 6 else 10))
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            setTextColor(Color.WHITE)
            background = rippleBg(ctx, AdminPalette.BRAND_700, 12f, rippleColor = 0x33FFFFFF)
            elevation = 0f
            stateListAnimator = null
            setOnClickListener { onClick() }
        }

    fun secondaryButton(ctx: Context, textStr: String, compact: Boolean = false, onClick: () -> Unit): Button =
        Button(ctx).apply {
            text = textStr
            isAllCaps = false
            textSize = if (compact) 12.5f else 14f
            minHeight = dp(ctx, if (compact) 38 else 46)
            minimumHeight = minHeight
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            setPadding(dp(ctx, if (compact) 14 else 18), dp(ctx, if (compact) 6 else 10), dp(ctx, if (compact) 14 else 18), dp(ctx, if (compact) 6 else 10))
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            setTextColor(AdminPalette.BRAND_700)
            background = rippleBg(ctx, AdminPalette.BRAND_50, 12f, AdminPalette.BRAND_BORDER, 1, 0x22245B8F)
            elevation = 0f
            stateListAnimator = null
            setOnClickListener { onClick() }
        }

    fun dangerButton(ctx: Context, textStr: String, compact: Boolean = false, onClick: () -> Unit): Button =
        Button(ctx).apply {
            text = textStr
            isAllCaps = false
            textSize = if (compact) 12.5f else 14f
            minHeight = dp(ctx, if (compact) 38 else 46)
            minimumHeight = minHeight
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            setPadding(dp(ctx, if (compact) 14 else 18), dp(ctx, if (compact) 6 else 10), dp(ctx, if (compact) 14 else 18), dp(ctx, if (compact) 6 else 10))
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            setTextColor(AdminPalette.DANGER)
            background = rippleBg(ctx, AdminPalette.DANGER_BG, 12f, AdminPalette.DANGER_BORDER, 1, 0x22B42318)
            elevation = 0f
            stateListAnimator = null
            setOnClickListener { onClick() }
        }

    fun filterChip(ctx: Context, textStr: String, active: Boolean, onClick: () -> Unit): Button =
        Button(ctx).apply {
            text = textStr
            isAllCaps = false
            textSize = 12f
            minHeight = dp(ctx, 36)
            minimumHeight = minHeight
            setPadding(dp(ctx, 13), dp(ctx, 6), dp(ctx, 13), dp(ctx, 6))
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            fontFeatureSettings = "tnum"
            setTextColor(if (active) Color.WHITE else AdminPalette.TEXT_BODY)
            background = rippleBg(
                ctx,
                if (active) AdminPalette.BRAND_700 else AdminPalette.SURFACE,
                11f,
                if (active) AdminPalette.BRAND_700 else AdminPalette.INPUT_BORDER,
                1,
                if (active) 0x33FFFFFF else 0x1A245B8F
            )
            elevation = 0f
            stateListAnimator = null
            setOnClickListener { onClick() }
        }

    fun input(ctx: Context, hintStr: String, initial: String = "", multiline: Boolean = false): EditText =
        EditText(ctx).apply {
            hint = hintStr
            setText(initial)
            textSize = 14f
            setTextColor(AdminPalette.TEXT_PRIMARY)
            setHintTextColor(AdminPalette.TEXT_HINT)
            setPadding(dp(ctx, 13), dp(ctx, 11), dp(ctx, 13), dp(ctx, 11))
            background = roundedBg(AdminPalette.SURFACE, 12f, AdminPalette.INPUT_BORDER, dp(ctx, 1), ctx)
            if (multiline) {
                minLines = 3
                maxLines = 6
                gravity = Gravity.TOP or Gravity.START
            } else {
                setSingleLine(true)
            }
        }

    fun spinner(ctx: Context, items: List<String>, selectedIndex: Int): Spinner =
        Spinner(ctx).apply {
            adapter = ArrayAdapter(ctx, android.R.layout.simple_spinner_dropdown_item, items)
            setSelection(selectedIndex.coerceIn(0, (items.size - 1).coerceAtLeast(0)))
            setPadding(dp(ctx, 8), dp(ctx, 4), dp(ctx, 8), dp(ctx, 4))
            minimumHeight = dp(ctx, 44)
            background = roundedBg(AdminPalette.SURFACE, 12f, AdminPalette.INPUT_BORDER, dp(ctx, 1), ctx)
        }

    fun fieldLabel(ctx: Context, textStr: String, hintStr: String = ""): LinearLayout =
        LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            addView(label(ctx, textStr, 12f, AdminPalette.TEXT_BODY, bold = true))
            if (hintStr.isNotBlank()) {
                addView(label(ctx, hintStr, 11.5f, AdminPalette.TEXT_MUTED).apply {
                    setPadding(0, dp(ctx, 2), 0, 0)
                })
            }
        }

    fun toggleRow(ctx: Context, title: String, checked: Boolean, onChange: (Boolean) -> Unit): Switch =
        Switch(ctx).apply {
            text = title
            isChecked = checked
            textSize = 14f
            setTextColor(AdminPalette.TEXT_PRIMARY)
            setPadding(dp(ctx, 2), dp(ctx, 10), dp(ctx, 2), dp(ctx, 10))
            setOnCheckedChangeListener { _, value -> onChange(value) }
        }

    fun noticeBanner(ctx: Context, message: String, isError: Boolean = false, isWarning: Boolean = false): TextView {
        val bg = when {
            isError -> AdminPalette.DANGER_BG
            isWarning -> AdminPalette.WARN_BG
            else -> AdminPalette.BRAND_50
        }
        val border = when {
            isError -> AdminPalette.DANGER_BORDER
            isWarning -> AdminPalette.WARN_BORDER
            else -> AdminPalette.BRAND_BORDER
        }
        val fg = when {
            isError -> AdminPalette.DANGER
            isWarning -> AdminPalette.WARN_TEXT
            else -> AdminPalette.BRAND_900
        }
        return label(ctx, message, 12.5f, fg, bold = false).apply {
            setPadding(dp(ctx, 13), dp(ctx, 10), dp(ctx, 13), dp(ctx, 10))
            background = roundedBg(bg, 12f, border, dp(ctx, 1), ctx)
        }
    }

    fun emptyState(ctx: Context, title: String, subtitle: String = ""): LinearLayout =
        card(ctx, paddingDp = 24, bgColor = AdminPalette.SURFACE, borderColor = AdminPalette.BORDER, radiusDp = 16f).apply {
            gravity = Gravity.CENTER
            addView(label(ctx, title, 14f, AdminPalette.TEXT_PRIMARY, bold = true).apply {
                gravity = Gravity.CENTER
            })
            if (subtitle.isNotBlank()) {
                addView(label(ctx, subtitle, 12.5f, AdminPalette.TEXT_MUTED).apply {
                    gravity = Gravity.CENTER
                    setPadding(0, dp(ctx, 4), 0, 0)
                })
            }
        }

    fun operationTile(
        ctx: Context,
        title: String,
        description: String,
        color: Int,
        icon: AdminIcon,
        onClick: () -> Unit
    ): LinearLayout = LinearLayout(ctx).apply {
        orientation = LinearLayout.VERTICAL
        val pad = dp(ctx, 14)
        setPadding(pad, pad, pad, pad)
        minimumHeight = dp(ctx, 92)
        background = rippleBg(ctx, color, 16f, rippleColor = 0x33FFFFFF)
        isClickable = true
        isFocusable = true
        setOnClickListener { onClick() }

        val topRow = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        topRow.addView(
            label(ctx, title, 14.5f, Color.WHITE, bold = true).apply {
                maxLines = 2
                ellipsize = TextUtils.TruncateAt.END
            },
            LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(ctx, 8) }
        )
        topRow.addView(AdminIconView(ctx, icon, 0xE6FFFFFF.toInt()), LinearLayout.LayoutParams(dp(ctx, 20), dp(ctx, 20)))
        addView(topRow, LinearLayout.LayoutParams(-1, -2))

        val spacer = View(ctx)
        addView(spacer, LinearLayout.LayoutParams(-1, 0, 1f))

        addView(label(ctx, description, 11.5f, 0xD9FFFFFF.toInt(), tabular = true).apply {
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            setPadding(0, dp(ctx, 6), 0, 0)
        })
    }

    fun listRow(ctx: Context, title: String, meta: String, prefixCode: String = "", onClick: () -> Unit): LinearLayout =
        LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(ctx, 14), dp(ctx, 13), dp(ctx, 12), dp(ctx, 13))
            background = rippleBg(ctx, AdminPalette.SURFACE, 0f, rippleColor = 0x16245B8F)
            isClickable = true
            isFocusable = true
            setOnClickListener { onClick() }

            val col = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
            if (prefixCode.isNotBlank()) {
                val headingRow = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                }
                headingRow.addView(label(ctx, prefixCode, 12f, AdminPalette.BRAND_700, bold = true, mono = true).apply {
                    setPadding(0, 0, dp(ctx, 8), 0)
                })
                headingRow.addView(label(ctx, title, 14.5f, AdminPalette.TEXT_PRIMARY, bold = true).apply {
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                }, LinearLayout.LayoutParams(0, -2, 1f))
                col.addView(headingRow)
            } else {
                col.addView(label(ctx, title, 14.5f, AdminPalette.TEXT_PRIMARY, bold = true).apply {
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                })
            }
            if (meta.isNotBlank()) {
                col.addView(label(ctx, meta, 12f, AdminPalette.TEXT_MUTED, tabular = true).apply {
                    maxLines = 1
                    ellipsize = TextUtils.TruncateAt.END
                    setPadding(0, dp(ctx, 2), 0, 0)
                })
            }
            addView(col, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(ctx, 10) })
            addView(AdminIconView(ctx, AdminIcon.CHEVRON_RIGHT, 0xFF94A3B8.toInt()), LinearLayout.LayoutParams(dp(ctx, 18), dp(ctx, 18)))
        }
}
