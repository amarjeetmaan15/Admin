package privateadmin.internal

import android.app.AlertDialog
import android.app.TimePickerDialog
import android.content.Intent
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.Editable
import android.text.InputType
import android.text.TextUtils
import android.text.TextWatcher
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.AutoCompleteTextView
import android.widget.CheckBox
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.GridLayout
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

class MainActivity : ComponentActivity() {
    private val api = SupabaseApi()
    private lateinit var dao: LocalDao
    private lateinit var sync: SyncEngine
    private val dataInitMutex = Mutex()

    private var currentMdmRevision = 0L
    private var lang = UiLanguage.EN
    private var currentHomeTab = "existing"
    private var currentBackAction: (() -> Unit)? = null

    private var body: LinearLayout? = null
    private var pageScroll: ScrollView? = null
    private var routeListScrollY = 0
    private var routeListSearch = ""

    private var posterUrlField: EditText? = null
    private var posterPreview: ImageView? = null
    private var posterDeleteBtn: View? = null
    private var adConfig = JSONObject()

    private var reviewFilter = "pending"
    private var routePublishInFlight = false

    private var historyItems = mutableListOf<JSONObject>()
    private var historyHasMore = false
    private var historyState: JSONObject? = null
    private var historyList: LinearLayout? = null
    private var historyStatus: TextView? = null
    private var historyLoading = false
    private var historyFilterOperation = ""
    private var historyFilterType = ""
    private var historyFilterSource = ""
    private var historyFilterSearch = ""
    private var historyFilterFrom = ""
    private var historyFilterTo = ""

    private var historyMonitorList: LinearLayout? = null
    private var historyMonitorLoading = false
    private var historyMonitorStatusValue = "pending"
    private var historyMonitorState: JSONObject? = null
    private var historyMonitorError = ""

    private val posterPicker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) {
            task {
                val mime = contentResolver.getType(uri)
                    ?: throw IllegalStateException("Cannot identify image type.")
                val ext = when (mime) {
                    "image/jpeg" -> "jpg"
                    "image/png" -> "png"
                    "image/webp" -> "webp"
                    else -> throw IllegalStateException("Use JPG, PNG or WebP image.")
                }
                val bytes = contentResolver.openInputStream(uri)?.use { it.readBytes() }
                    ?: throw IllegalStateException("Unable to read selected image.")
                if (bytes.size > 8 * 1024 * 1024) {
                    throw IllegalStateException("Image is larger than 8 MB.")
                }
                val path = "campaign-${System.currentTimeMillis()}-${(100000..999999).random()}.$ext"
                val url = api.uploadAdPoster(path, bytes, mime)
                posterUrlField?.setText(url)
                val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                if (bmp != null) {
                    posterPreview?.setImageBitmap(bmp)
                    posterPreview?.visibility = View.VISIBLE
                }
                posterDeleteBtn?.visibility = View.VISIBLE
                toast("Poster uploaded. Preview updated. Tap Save My Advertisement.")
            }
        }
    }

    private fun dp(v: Int): Int = AdminUi.dp(this, v)
    private fun tr(en: String, hi: String, pa: String): String = uiText(en, hi, pa, lang)
    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_LONG).show()

    private fun task(fn: suspend () -> Unit) {
        lifecycleScope.launch {
            try {
                fn()
            } catch (e: Exception) {
                toast(e.message ?: "Request failed")
            }
        }
    }

    private fun confirm(message: String, yes: () -> Unit) {
        AlertDialog.Builder(this)
            .setTitle("Please confirm")
            .setMessage(message)
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Confirm") { _, _ -> yes() }
            .show()
    }

    private fun add(v: View, bottomMarginDp: Int = 10) {
        body?.addView(v, LinearLayout.LayoutParams(-1, -2).apply {
            bottomMargin = dp(bottomMarginDp)
        })
    }

    private fun addTo(parent: LinearLayout, v: View, bottomMarginDp: Int = 8) {
        parent.addView(v, LinearLayout.LayoutParams(-1, -2).apply {
            bottomMargin = dp(bottomMarginDp)
        })
    }

    private suspend fun prepareData(): Long = dataInitMutex.withLock {
        SnapshotSeeder.seed(assets, dao)
        sync.sync()
    }.also { currentMdmRevision = it }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                goBack()
            }
        })
        dao = LocalDb.get(this).dao()
        sync = SyncEngine(api, dao)
        val prefs = getPreferences(0)
        lang = runCatching { UiLanguage.valueOf(prefs.getString("lang", "EN") ?: "EN") }
            .getOrDefault(UiLanguage.EN)
        if (prefs.contains("access")) {
            api.session = Session(
                prefs.getString("access", "") ?: "",
                prefs.getString("refresh", "") ?: "",
                prefs.getLong("expiry", 0L)
            )
            home()
        } else {
            login()
        }
    }

    private fun goBack() {
        val action = currentBackAction
        if (action != null) {
            currentBackAction = null
            action()
            return
        }
        AlertDialog.Builder(this)
            .setMessage("Do you want to exit Bustime Operations?")
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Exit") { _, _ -> finish() }
            .show()
    }

    private fun saveLanguage(next: UiLanguage) {
        lang = next
        getPreferences(0).edit().putString("lang", next.name).apply()
    }

    private fun buildTopBar(titleText: String, showBack: Boolean, showLangPicker: Boolean, onBackAction: (() -> Unit)? = null): LinearLayout {
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(AdminPalette.SURFACE)
            setPadding(dp(16), dp(12), dp(16), dp(12))
        }
        if (showBack) {
            val backBtn = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER
                setPadding(dp(8), dp(6), dp(12), dp(6))
                background = AdminUi.rippleBg(
                    this@MainActivity,
                    AdminPalette.BRAND_50,
                    10f,
                    AdminPalette.BRAND_BORDER,
                    1,
                    0x22245B8F
                )
                isClickable = true
                isFocusable = true
                setOnClickListener {
                    if (onBackAction != null) onBackAction() else goBack()
                }
                addView(
                    AdminIconView(this@MainActivity, AdminIcon.BACK, AdminPalette.BRAND_700),
                    LinearLayout.LayoutParams(dp(16), dp(16)).apply { marginEnd = dp(4) }
                )
                addView(AdminUi.label(this@MainActivity, tr("Back", "वापस", "ਵਾਪਸ"), 12.5f, AdminPalette.BRAND_700, bold = true))
            }
            bar.addView(backBtn, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(12) })
        } else {
            bar.addView(
                ImageView(this).apply {
                    setImageResource(R.drawable.admin_logo)
                    scaleType = ImageView.ScaleType.FIT_CENTER
                },
                LinearLayout.LayoutParams(dp(32), dp(32)).apply { marginEnd = dp(10) }
            )
        }
        bar.addView(
            AdminUi.label(this, titleText, 16.5f, AdminPalette.TEXT_PRIMARY, bold = true).apply {
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
            },
            LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(8) }
        )
        if (showLangPicker) {
            val langCodes = listOf(UiLanguage.EN, UiLanguage.HI, UiLanguage.PA)
            val langNames = listOf("EN", "HI", "PA")
            val langSpinner = Spinner(this).apply {
                adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, langNames)
                setSelection(langCodes.indexOf(lang).coerceAtLeast(0), false)
                background = AdminUi.roundedBg(AdminPalette.CANVAS, 9f, AdminPalette.INPUT_BORDER, dp(1), this@MainActivity)
                setPadding(dp(6), dp(2), dp(6), dp(2))
                onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
                    private var initial = true
                    override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                        if (initial) {
                            initial = false
                            return
                        }
                        val picked = langCodes[position]
                        if (picked != lang) {
                            saveLanguage(picked)
                            home(currentHomeTab)
                        }
                    }

                    override fun onNothingSelected(parent: AdapterView<*>?) {}
                }
            }
            bar.addView(langSpinner, LinearLayout.LayoutParams(dp(72), dp(36)))
        }
        return bar
    }

    private fun screen(
        title: String,
        back: Boolean = true,
        subtitle: String = "",
        showLangPicker: Boolean = false,
        onBack: (() -> Unit)? = null
    ) {
        currentBackAction = if (back) (onBack ?: { home(currentHomeTab) }) else null
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(AdminPalette.CANVAS)
        }
        root.addView(buildTopBar(title, back, showLangPicker, onBack))
        root.addView(AdminUi.hairline(this, AdminPalette.BORDER))

        val scroll = ScrollView(this).apply {
            isFillViewport = true
            setBackgroundColor(AdminPalette.CANVAS)
        }
        pageScroll = scroll
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(28))
            tag = "admin_page_body"
        }
        if (subtitle.isNotBlank()) {
            container.addView(
                AdminUi.label(this, subtitle, 13f, AdminPalette.TEXT_SECONDARY).apply {
                    setPadding(0, 0, 0, dp(14))
                }
            )
        }
        body = container
        scroll.addView(container, FrameLayout.LayoutParams(-1, -2))
        root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(root)
    }

    private fun login() {
        currentBackAction = null
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(AdminPalette.CANVAS)
        }
        val scroll = ScrollView(this).apply { isFillViewport = true }
        val outer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(20), dp(36), dp(20), dp(36))
        }
        val card = AdminUi.card(this, paddingDp = 24, radiusDp = 20f)

        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        header.addView(
            ImageView(this).apply {
                setImageResource(R.drawable.admin_logo)
                scaleType = ImageView.ScaleType.FIT_CENTER
            },
            LinearLayout.LayoutParams(dp(56), dp(56)).apply { marginEnd = dp(14) }
        )
        val titleCol = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        titleCol.addView(AdminUi.label(this, "Bustime Admin", 20f, AdminPalette.TEXT_PRIMARY, bold = true))
        titleCol.addView(AdminUi.label(this, tr("Private owner access", "निजी मालिक पहुँच", "ਨਿੱਜੀ ਮਾਲਕ ਪਹੁੰਚ"), 13f, AdminPalette.TEXT_SECONDARY))
        header.addView(titleCol, LinearLayout.LayoutParams(0, -2, 1f))

        val langCodes = listOf(UiLanguage.EN, UiLanguage.HI, UiLanguage.PA)
        val langSpinner = Spinner(this).apply {
            adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, listOf("EN", "HI", "PA"))
            setSelection(langCodes.indexOf(lang).coerceAtLeast(0), false)
            background = AdminUi.roundedBg(AdminPalette.CANVAS, 9f, AdminPalette.INPUT_BORDER, dp(1), this@MainActivity)
            onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
                private var initial = true
                override fun onItemSelected(parent: AdapterView<*>?, view: View?, position: Int, id: Long) {
                    if (initial) { initial = false; return }
                    saveLanguage(langCodes[position])
                    login()
                }
                override fun onNothingSelected(parent: AdapterView<*>?) {}
            }
        }
        header.addView(langSpinner, LinearLayout.LayoutParams(dp(68), dp(36)))
        addTo(card, header, 20)

        addTo(card, AdminUi.fieldLabel(this, tr("Email", "ईमेल", "ਈਮੇਲ")), 6)
        val email = AdminUi.input(this, "owner@example.com").apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
        }
        addTo(card, email, 14)

        addTo(card, AdminUi.fieldLabel(this, tr("Password", "पासवर्ड", "ਪਾਸਵਰਡ")), 6)
        val pass = AdminUi.input(this, "Enter password").apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        }
        addTo(card, pass, 14)

        val errView = AdminUi.noticeBanner(this, "", isError = true).apply { visibility = View.GONE }
        addTo(card, errView, 12)

        val signInBtn = AdminUi.primaryButton(this, tr("Sign in", "साइन इन", "ਸਾਈਨ ਇਨ")) {}
        signInBtn.setOnClickListener {
            val e = email.text.toString().trim()
            val p = pass.text.toString()
            if (e.isBlank() || p.isEmpty()) {
                errView.text = "Enter both email and password."
                errView.visibility = View.VISIBLE
                return@setOnClickListener
            }
            errView.visibility = View.GONE
            signInBtn.isEnabled = false
            signInBtn.text = tr("Signing in…", "साइन इन हो रहा है…", "ਸਾਈਨ ਇਨ ਹੋ ਰਿਹਾ ਹੈ…")
            lifecycleScope.launch {
                try {
                    val s = api.signIn(e, p)
                    getPreferences(0).edit()
                        .putString("access", s.access)
                        .putString("refresh", s.refresh)
                        .putLong("expiry", s.expiresAt)
                        .apply()
                    home()
                } catch (ex: Exception) {
                    errView.text = ex.message ?: "Sign-in failed."
                    errView.visibility = View.VISIBLE
                    signInBtn.isEnabled = true
                    signInBtn.text = tr("Sign in", "साइन इन", "ਸਾਈਨ ਇਨ")
                }
            }
        }
        addTo(card, signInBtn, 16)

        card.addView(
            AdminUi.label(
                this,
                "Authorized Supabase owner UID required for publishing and review operations.",
                11.5f,
                AdminPalette.TEXT_MUTED
            ).apply { gravity = Gravity.CENTER }
        )

        outer.addView(card, LinearLayout.LayoutParams(-1, -2))
        scroll.addView(outer, FrameLayout.LayoutParams(-1, -2))
        root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(root)
    }

    private fun home(selectedTab: String = "existing") {
        currentHomeTab = selectedTab
        screen("Bustime Operations", back = false, showLangPicker = true)

        // Segmented top tabs
        val tabBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(4), dp(4), dp(4), dp(4))
            background = AdminUi.roundedBg(AdminPalette.BRAND_100, 12f, ctx = this@MainActivity)
        }
        fun addTab(label: String, key: String) {
            val active = selectedTab == key
            val tv = AdminUi.label(
                this,
                label,
                12.5f,
                if (active) Color.WHITE else AdminPalette.BRAND_900,
                bold = true
            ).apply {
                gravity = Gravity.CENTER
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
                setPadding(dp(8), dp(9), dp(8), dp(9))
                background = AdminUi.rippleBg(
                    this@MainActivity,
                    if (active) AdminPalette.BRAND_700 else Color.TRANSPARENT,
                    9f,
                    rippleColor = 0x22245B8F
                )
                isClickable = true
                isFocusable = true
                setOnClickListener { home(key) }
            }
            tabBar.addView(tv, LinearLayout.LayoutParams(0, -2, 1f))
        }
        addTab("Operations", "existing")
        addTab("Advertisement", "advertisement")
        addTab("Analytics", "analytics")
        add(tabBar, 14)

        when (selectedTab) {
            "existing" -> renderOperationsHome()
            "advertisement" -> advertisementTab()
            else -> analyticsTab()
        }

        // Utility actions
        val utilCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, dp(10), 0, 0)
        }
        addTo(utilCol, AdminUi.hairline(this, AdminPalette.BORDER), 14)
        addTo(
            utilCol,
            AdminUi.secondaryButton(this, tr("Check for Update", "अपडेट चेक करें", "ਅੱਪਡੇਟ ਚੈੱਕ ਕਰੋ")) {
                checkForUpdate()
            },
            10
        )
        addTo(
            utilCol,
            AdminUi.dangerButton(this, tr("Sign out", "साइन आउट", "ਸਾਈਨ ਆਉਟ")) {
                api.session = null
                getPreferences(0).edit().clear().apply()
                login()
            },
            0
        )
        add(utilCol, 0)
    }

    private fun renderOperationsHome() {
        val statusCard = AdminUi.card(this, paddingDp = 12, radiusDp = 14f)
        val statusTop = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val statusMeta = AdminUi.label(
            this,
            "Revision $currentMdmRevision · Loading cache…",
            12.5f,
            AdminPalette.TEXT_PRIMARY,
            bold = true,
            tabular = true
        )
        statusTop.addView(statusMeta, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(8) })
        statusTop.addView(
            AdminUi.secondaryButton(this, tr("Reload Data", "डेटा रीलोड", "ਡੇਟਾ ਰੀਲੋਡ"), compact = true) {
                reloadHomeData()
            }
        )
        statusCard.addView(statusTop)

        val alertBtn = AdminUi.label(this, "", 12f, AdminPalette.DANGER, bold = true, tabular = true).apply {
            visibility = View.GONE
            setPadding(dp(10), dp(7), dp(10), dp(7))
            background = AdminUi.rippleBg(
                this@MainActivity,
                AdminPalette.ALERT_BG,
                9f,
                AdminPalette.ALERT_BORDER,
                1,
                0x22B42318
            )
            isClickable = true
            isFocusable = true
            setOnClickListener { errors() }
        }
        statusCard.addView(alertBtn, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })
        add(statusCard, 14)

        val grid = GridLayout(this).apply {
            columnCount = 2
            useDefaultMargins = false
        }
        val routeSub = AdminUi.label(this, "Cached routes", 11f, Color.WHITE)
        val tiles = listOf(
            TileDef(tr("Sync now", "अभी सिंक करें", "ਹੁਣੇ ਸਿੰਕ ਕਰੋ"), "Fetch delta changes", AdminPalette.TILE_SYNC, AdminIcon.SYNC) {
                task { toast("Synced · revision " + prepareData()); home("existing") }
            },
            TileDef(tr("Route List", "रूट सूची", "ਰੂਟ ਸੂਚੀ"), "Browse all routes", AdminPalette.TILE_ROUTES, AdminIcon.LIST) { routeList() },
            TileDef(tr("Find Route", "रूट खोजें", "ਰੂਟ ਲੱਭੋ"), "Search stop, From, To", AdminPalette.TILE_FIND, AdminIcon.SEARCH) { findRoute() },
            TileDef(tr("Bus Stop List", "बस स्टॉप सूची", "ਬੱਸ ਸਟਾਪ ਸੂਚੀ"), "Browse all stops", AdminPalette.TILE_STOPS, AdminIcon.PIN) { placeList() },
            TileDef(tr("Recycle Bin", "रिसायकल बिन", "ਰੀਸਾਈਕਲ ਬਿਨ"), "Restore or delete", AdminPalette.TILE_RECYCLE, AdminIcon.TRASH) { recycle() },
            TileDef(tr("Review Center", "रिव्यू सेंटर", "ਰੀਵਿਊ ਸੈਂਟਰ"), "Submissions queue", AdminPalette.TILE_REVIEW, AdminIcon.CLIPBOARD) { reviews() },
            TileDef(tr("Bus Directory", "बस डायरेक्टरी", "ਬੱਸ ਡਾਇਰੈਕਟਰੀ"), "Manage operators", AdminPalette.TILE_DIRECTORY, AdminIcon.BUS) { busDirectory() },
            TileDef(tr("History", "हिस्ट्री", "ਇਤਿਹਾਸ"), "Published change log", AdminPalette.TILE_HISTORY, AdminIcon.HISTORY) { history(true) },
            TileDef(tr("Errors", "त्रुटियाँ", "ਗਲਤੀਆਂ"), "Sync failures & retry", AdminPalette.TILE_ERRORS, AdminIcon.ALERT) { errors() },
            TileDef(tr("Add Route", "रूट जोड़ें", "ਰੂਟ ਜੋੜੋ"), "Create & preview", AdminPalette.TILE_ADD_ROUTE, AdminIcon.PLUS) { editRoute(null) },
            TileDef(tr("Correction Route", "रूट सुधारें", "ਰੂਟ ਸੋਧੋ"), "Edit existing route", AdminPalette.TILE_CORRECT, AdminIcon.EDIT) { routeListForCorrection() },
            TileDef(tr("Add Bus Stop", "बस स्टॉप जोड़ें", "ਬੱਸ ਸਟਾਪ ਜੋੜੋ"), "EN, HI & PA names", AdminPalette.TILE_ADD_STOP, AdminIcon.PIN) { editPlace(null) }
        )

        tiles.forEachIndexed { index, def ->
            val tile = AdminUi.operationTile(this, def.title, def.desc, def.color, def.icon, def.onClick)
            grid.addView(
                tile,
                GridLayout.LayoutParams().apply {
                    width = 0
                    height = dp(92)
                    columnSpec = GridLayout.spec(index % 2, 1f)
                    rowSpec = GridLayout.spec(index / 2)
                    setMargins(
                        if (index % 2 == 0) 0 else dp(5),
                        dp(5),
                        if (index % 2 == 1) 0 else dp(5),
                        dp(5)
                    )
                }
            )
        }
        add(grid, 8)
        routeSub.visibility = View.GONE

        lifecycleScope.launch {
            runCatching {
                SnapshotSeeder.seed(assets, dao)
                val rev = dao.meta()?.revision ?: 0L
                val rCount = dao.allRoutes().size
                val pCount = dao.allPlaces().size
                currentMdmRevision = rev
                statusMeta.text = "Revision $rev · $rCount routes · $pCount stops"
            }
            runCatching {
                val rev = prepareData()
                val rCount = dao.allRoutes().size
                val pCount = dao.allPlaces().size
                statusMeta.text = "Revision $rev · $rCount routes · $pCount stops"
            }
            loadHomeStatus(alertBtn)
        }
    }

    private data class TileDef(
        val title: String,
        val desc: String,
        val color: Int,
        val icon: AdminIcon,
        val onClick: () -> Unit
    )

    private fun loadHomeStatus(alert: TextView) {
        lifecycleScope.launch {
            try {
                val result = api.history(JSONObject().put("action", "sync-monitor").put("status", "pending"))
                if (!result.optBoolean("ok", true)) {
                    throw IllegalStateException(result.optString("error", "Sync status request failed."))
                }
                val devices = result.optJSONArray("devices") ?: JSONArray()
                val errors = result.optJSONArray("errors") ?: JSONArray()
                val pending = (0 until errors.length()).count { errors.optJSONObject(it)?.optString("status") == "pending" }
                val failed = (0 until devices.length()).count { index ->
                    val raw = devices.optJSONObject(index)?.opt("last_error")
                    raw != null && raw != JSONObject.NULL && raw.toString().trim().isNotEmpty()
                }
                if (pending == 0 && failed == 0) {
                    alert.visibility = View.GONE
                } else {
                    alert.text = "Pending errors: $pending  ·  Devices with errors: $failed"
                    alert.visibility = View.VISIBLE
                }
            } catch (_: Exception) {
                alert.text = "Sync monitor unavailable"
                alert.visibility = View.VISIBLE
            }
        }
    }

    private fun reloadHomeData() {
        task {
            toast("Reloading full Master Data…")
            val revision = reloadFullData()
            toast("Full data reloaded · revision $revision")
            home(currentHomeTab)
        }
    }

    private suspend fun reloadFullData(): Long = dataInitMutex.withLock {
        val snapshot = api.snapshot()
        val placesJson = snapshot.optJSONArray("places")
            ?: throw IllegalStateException("Master Data snapshot did not include places.")
        val routesJson = snapshot.optJSONArray("routes")
            ?: throw IllegalStateException("Master Data snapshot did not include routes.")
        val snapshotRevision = snapshot.optLong("snapshotRevision", 0L)
        if (placesJson.length() == 0 || routesJson.length() == 0 || snapshotRevision <= 0L) {
            throw IllegalStateException("Supabase Master Data returned an incomplete snapshot. Local data was kept unchanged.")
        }
        val places = (0 until placesJson.length()).map { index ->
            val p = placesJson.getJSONObject(index)
            PlaceRow(
                p.getString("id"),
                p.optString("kind", "place"),
                p.optJSONObject("name")?.toString() ?: "{}",
                p.optString("city").ifBlank { null },
                p.optString("district").ifBlank { null },
                p.toString()
            )
        }
        val routes = (0 until routesJson.length()).map { index ->
            val r = routesJson.getJSONObject(index)
            RouteRow(
                r.getString("id"),
                r.toString(),
                r.optString("from"),
                r.optString("to"),
                r.optString("time").ifBlank { null }
            )
        }
        dao.replaceSnapshot(places, routes, SyncMeta(revision = snapshotRevision))
        sync.sync()
    }.also { currentMdmRevision = it }

    private fun checkForUpdate() {
        task {
            toast("Checking for updates…")
            // Only install published, non-draft, non-prerelease APKs. Debug/testing
            // builds must never be offered as phone updates.
            val releases = withContext(Dispatchers.IO) {
                val connection = URL("https://api.github.com/repos/amarjeetmaan15/Admin/releases?per_page=100")
                    .openConnection() as HttpURLConnection
                connection.connectTimeout = 15000
                connection.readTimeout = 20000
                connection.setRequestProperty("Accept", "application/vnd.github+json")
                connection.setRequestProperty("User-Agent", "Bustime-Admin-Updater")
                try {
                    if (connection.responseCode !in 200..299) {
                        throw IllegalStateException("Update check failed (HTTP ${connection.responseCode}).")
                    }
                    JSONArray(connection.inputStream.bufferedReader().use { it.readText() })
                } finally {
                    connection.disconnect()
                }
            }

            data class UpdateCandidate(val code: Long, val apkUrl: String, val tag: String)
            val candidate = (0 until releases.length()).mapNotNull { index ->
                val release = releases.optJSONObject(index) ?: return@mapNotNull null
                if (release.optBoolean("draft", true) || release.optBoolean("prerelease", false)) return@mapNotNull null
                val code = Regex("build-(\\\\d+)", RegexOption.IGNORE_CASE)
                    .find(release.optString("tag_name"))?.groupValues?.get(1)?.toLongOrNull()
                    ?: return@mapNotNull null
                val assets = release.optJSONArray("assets") ?: return@mapNotNull null
                var url = ""
                for (assetIndex in 0 until assets.length()) {
                    val asset = assets.optJSONObject(assetIndex) ?: continue
                    if (asset.optString("name").endsWith(".apk", true)) {
                        url = asset.optString("browser_download_url")
                        if (url.isNotBlank()) break
                    }
                }
                if (url.isBlank() || !url.startsWith("https://github.com/amarjeetmaan15/Admin/releases/download/")) {
                    return@mapNotNull null
                }
                UpdateCandidate(code, url, release.optString("tag_name"))
            }.maxByOrNull { it.code }
                ?: throw IllegalStateException("No signed stable APK release is available yet.")

            val installedInfo = packageManager.getPackageInfo(packageName, 0)
            @Suppress("DEPRECATION")
            val installedCode = if (Build.VERSION.SDK_INT >= 28) installedInfo.longVersionCode else installedInfo.versionCode.toLong()
            if (candidate.code <= installedCode) {
                toast("You're using the latest version (Build ${installedCode}).")
                return@task
            }

            toast("New update ${candidate.tag} found. Downloading…")
            val apk = withContext(Dispatchers.IO) {
                val connection = URL(candidate.apkUrl).openConnection() as HttpURLConnection
                connection.connectTimeout = 15000
                connection.readTimeout = 60000
                connection.instanceFollowRedirects = true
                try {
                    if (connection.responseCode !in 200..299) {
                        throw IllegalStateException("APK download failed (HTTP ${connection.responseCode}).")
                    }
                    val file = File(cacheDir, "admin-update-${candidate.code}.apk")
                    connection.inputStream.use { input -> file.outputStream().use { output -> input.copyTo(output) } }
                    if (!file.isFile || file.length() <= 0L) {
                        throw IllegalStateException("Downloaded APK is empty.")
                    }
                    file
                } finally {
                    connection.disconnect()
                }
            }

            val archiveFlags = if (Build.VERSION.SDK_INT >= 28) {
                android.content.pm.PackageManager.GET_SIGNING_CERTIFICATES
            } else {
                @Suppress("DEPRECATION")
                android.content.pm.PackageManager.GET_SIGNATURES
            }
            @Suppress("DEPRECATION")
            val downloadedInfo = packageManager.getPackageArchiveInfo(apk.absolutePath, archiveFlags)
                ?: throw IllegalStateException("Downloaded file is not a valid Android APK.")
            if (downloadedInfo.packageName != packageName) {
                throw IllegalStateException("Update package mismatch: expected $packageName, received ${downloadedInfo.packageName}.")
            }
            @Suppress("DEPRECATION")
            val downloadedCode = if (Build.VERSION.SDK_INT >= 28) downloadedInfo.longVersionCode else downloadedInfo.versionCode.toLong()
            if (downloadedCode != candidate.code) {
                throw IllegalStateException("APK version mismatch: release tag is Build ${candidate.code}, but APK versionCode is ${downloadedCode}.")
            }

            @Suppress("DEPRECATION")
            val installedSigningInfo = packageManager.getPackageInfo(packageName, archiveFlags)
            val signaturesMatch = if (Build.VERSION.SDK_INT >= 28) {
                val installedSigners = installedSigningInfo.signingInfo?.apkContentsSigners
                    ?.map { it.toCharsString() }?.toSet()
                val downloadedSigners = downloadedInfo.signingInfo?.apkContentsSigners
                    ?.map { it.toCharsString() }?.toSet()
                installedSigners != null && installedSigners.isNotEmpty() && installedSigners == downloadedSigners
            } else {
                @Suppress("DEPRECATION")
                val installedSigners = installedSigningInfo.signatures?.map { it.toCharsString() }?.toSet()
                @Suppress("DEPRECATION")
                val downloadedSigners = downloadedInfo.signatures?.map { it.toCharsString() }?.toSet()
                installedSigners != null && installedSigners.isNotEmpty() && installedSigners == downloadedSigners
            }
            if (!signaturesMatch) {
                throw IllegalStateException("Update blocked: this APK is signed with a different key than the installed app. Restore the original Admin signing key in GitHub Actions before publishing an update.")
            }

            if (Build.VERSION.SDK_INT >= 26 && !packageManager.canRequestPackageInstalls()) {
                startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))
                toast("Allow app installs, then tap Check for Update again.")
                return@task
            }
            val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.fileprovider", apk)
            val install = Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            startActivity(install)
        }
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    private fun placeName(p: PlaceRow): String {
        val n = runCatching { JSONObject(p.names) }.getOrDefault(JSONObject())
        return n.optString("en").ifBlank { n.optString("hi").ifBlank { n.optString("pa").ifBlank { p.id } } }
    }

    private fun normalizePlaceText(value: String): String =
        value.trim().lowercase(Locale.ROOT).replace(Regex("\\s+"), " ")

    private fun resolvePlaceByName(value: String, places: List<PlaceRow>): PlaceRow? {
        val wanted = normalizePlaceText(value)
        if (wanted.isBlank()) return null
        return places.firstOrNull { p ->
            val names = runCatching { JSONObject(p.names) }.getOrDefault(JSONObject())
            val payload = runCatching { JSONObject(p.payload) }.getOrDefault(JSONObject())
            val candidates = mutableListOf(
                p.id, names.optString("en"), names.optString("hi"), names.optString("pa"), placeName(p)
            )
            val aliases = payload.optJSONArray("aliases")
            if (aliases != null) for (i in 0 until aliases.length()) candidates.add(aliases.optString(i))
            candidates.any { it.isNotBlank() && normalizePlaceText(it) == wanted }
        }
    }

    private fun parseIsoMillis(value: String): Long {
        if (value.isBlank()) return 0L
        val patterns = listOf(
            "yyyy-MM-dd'T'HH:mm:ss.SSSSSSXXX",
            "yyyy-MM-dd'T'HH:mm:ss.SSSXXX",
            "yyyy-MM-dd'T'HH:mm:ssXXX",
            "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
            "yyyy-MM-dd'T'HH:mm:ss'Z'"
        )
        for (pat in patterns) {
            val parsed = runCatching {
                SimpleDateFormat(pat, Locale.US).apply {
                    timeZone = TimeZone.getTimeZone("UTC")
                }.parse(value)?.time
            }.getOrNull()
            if (parsed != null) return parsed
        }
        return runCatching {
            if (Build.VERSION.SDK_INT >= 26) java.time.Instant.parse(value).toEpochMilli() else 0L
        }.getOrDefault(0L)
    }

    private fun historyDate(value: String): String {
        if (value.isBlank()) return "Date unavailable"
        val ms = parseIsoMillis(value)
        if (ms <= 0L) return value
        return runCatching {
            SimpleDateFormat("dd MMM yyyy · hh:mm a", Locale("en", "IN")).apply {
                timeZone = TimeZone.getTimeZone("Asia/Kolkata")
            }.format(Date(ms))
        }.getOrDefault(value)
    }

    private fun newStopDraft() = JSONObject().put("place_id", JSONObject.NULL).put("name", "").put("time", "")

    private fun routeTimeMinutes(value: String): Int? {
        val m = Regex("^([01]\\d|2[0-3]):([0-5]\\d)$").matchEntire(value.trim()) ?: return null
        return m.groupValues[1].toInt() * 60 + m.groupValues[2].toInt()
    }

    private suspend fun publishSharedChanges(changes: JSONArray): JSONObject {
        if (currentMdmRevision <= 0L) prepareData()
        val latest = api.publish(JSONObject().put("action", "list"))
        val state = latest.optJSONObject("state")
            ?: throw IllegalStateException("Could not verify the latest published revision. Nothing was published; retry when connected.")
        val serverRevision = state.optLong("revision", -1L)
        if (serverRevision < 0L) throw IllegalStateException("The server did not return a valid publish revision.")
        if (serverRevision != currentMdmRevision) {
            throw IllegalStateException("This Admin app is out of date (device revision $currentMdmRevision, server revision $serverRevision). Refresh the latest data before publishing. Your current edits have not been published.")
        }
        val result = api.publish(
            JSONObject()
                .put("action", "publish")
                .put("source", "android_app")
                .put("expected_revision", serverRevision)
                .put("changes", changes)
        )
        currentMdmRevision = maxOf(currentMdmRevision, result.optLong("revision", serverRevision))
        return result
    }

    private suspend fun restoreRecycleItem(id: Long): JSONObject {
        if (currentMdmRevision <= 0L) prepareData()
        val latest = api.publish(JSONObject().put("action", "list"))
        val state = latest.optJSONObject("state")
            ?: throw IllegalStateException("Could not verify the latest published revision. Nothing was restored.")
        val serverRevision = state.optLong("revision", -1L)
        if (serverRevision < 0L || serverRevision != currentMdmRevision) {
            throw IllegalStateException("This Admin app is out of date. Refresh the latest data before restoring.")
        }
        val result = api.publish(
            JSONObject()
                .put("action", "recycle-restore")
                .put("id", id)
                .put("source", "android_app")
                .put("expected_revision", serverRevision)
        )
        currentMdmRevision = maxOf(currentMdmRevision, result.optLong("revision", serverRevision))
        return result
    }

    private suspend fun publishChange(type: String, id: String, op: String, payload: JSONObject) =
        publishSharedChanges(
            JSONArray().put(
                JSONObject()
                    .put("entity_type", type)
                    .put("entity_id", id)
                    .put("operation", op)
                    .put("payload", payload)
            )
        )

    // -------------------------------------------------------------------------
    // Route List & Correction List
    // -------------------------------------------------------------------------

    private fun routeList() {
        screen(tr("Route List", "रूट सूची", "ਰੂਟ ਸੂਚੀ"), true, "Browse and search all published routes cached on this device.")
        val searchInput = AdminUi.input(this, "Search by R-number, stop name, service, or ID", routeListSearch)
        add(searchInput, 10)
        val countText = AdminUi.label(this, "", 12f, AdminPalette.TEXT_MUTED, bold = true, tabular = true)
        add(countText, 10)
        val listHost = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        add(listHost, 0)

        suspend fun render(q: String) {
            val all = dao.allRoutes()
            val places = dao.allPlaces()
            val placeMap = places.associateBy { it.id }
            val query = q.trim()
            val numericQuery = query.removePrefix("R").removePrefix("r")
            val numberOnly = numericQuery.isNotEmpty() && numericQuery.all { it.isDigit() }
            val rows = all.mapIndexedNotNull { index, r ->
                val j = JSONObject(r.payload)
                val routeNumber = index + 1
                val names = mutableListOf(
                    r.id, r.fromId, r.toId,
                    placeMap[r.fromId]?.let { placeName(it) } ?: r.fromId,
                    placeMap[r.toId]?.let { placeName(it) } ?: r.toId
                )
                val arr = j.optJSONArray("stops") ?: JSONArray()
                for (i in 0 until arr.length()) {
                    val id = arr.optJSONObject(i)?.optString("place") ?: arr.optString(i)
                    names.add(id)
                    placeMap[id]?.let { names.add(placeName(it)) }
                }
                val match = if (query.isBlank()) true
                else if (numberOnly) numericQuery.toIntOrNull() == routeNumber
                else names.any { it.contains(query, true) } || j.optString("service").contains(query, true)
                if (match) routeNumber to r else null
            }

            listHost.removeAllViews()
            countText.text = "${rows.size} routes"
            if (rows.isEmpty()) {
                listHost.addView(AdminUi.emptyState(this@MainActivity, "No matching routes", "Try another route number, stop name, or clear your search."))
                return
            }
            val listCard = AdminUi.card(this@MainActivity, paddingDp = 0, radiusDp = 16f)
            rows.forEachIndexed { idx, (routeNumber, r) ->
                val j = JSONObject(r.payload)
                val from = placeMap[r.fromId]?.let { placeName(it) } ?: r.fromId
                val to = placeMap[r.toId]?.let { placeName(it) } ?: r.toId
                val meta = listOfNotNull(
                    r.time?.let { "Departs $it" } ?: "No departure time",
                    j.optString("service").takeIf { it.isNotBlank() },
                    r.id
                ).joinToString(" · ")
                listCard.addView(AdminUi.listRow(this@MainActivity, "$from → $to", meta, "R$routeNumber") {
                    routeListScrollY = pageScroll?.scrollY ?: 0
                    routeListSearch = q
                    routeDetail(r)
                })
                if (idx < rows.lastIndex) listCard.addView(AdminUi.hairline(this@MainActivity))
            }
            listHost.addView(listCard)
        }

        task {
            prepareData()
            render(routeListSearch)
            pageScroll?.post { pageScroll?.scrollTo(0, routeListScrollY) }
        }
        searchInput.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, st: Int, c: Int, a: Int) {}
            override fun onTextChanged(s: CharSequence?, st: Int, b: Int, c: Int) {
                routeListSearch = s?.toString().orEmpty()
                routeListScrollY = 0
                lifecycleScope.launch { render(routeListSearch) }
            }
            override fun afterTextChanged(e: Editable?) {}
        })
    }

    private fun routeListForCorrection() {
        screen(tr("Correction Route", "रूट सुधारें", "ਰੂਟ ਸੋਧੋ"), true, "Select a route to edit stops, times, or service name.")
        val searchInput = AdminUi.input(this, "Search routes")
        add(searchInput, 10)
        val countText = AdminUi.label(this, "", 12f, AdminPalette.TEXT_MUTED, bold = true, tabular = true)
        add(countText, 10)
        val listHost = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        add(listHost, 0)

        suspend fun render(q: String) {
            val all = dao.allRoutes()
            val places = dao.allPlaces()
            val placeMap = places.associateBy { it.id }
            val rows = all.filter { r ->
                val j = JSONObject(r.payload)
                val names = mutableListOf(
                    r.id, r.fromId, r.toId,
                    placeMap[r.fromId]?.let { placeName(it) } ?: r.fromId,
                    placeMap[r.toId]?.let { placeName(it) } ?: r.toId
                )
                val a = j.optJSONArray("stops") ?: JSONArray()
                for (i in 0 until a.length()) {
                    val id = a.optJSONObject(i)?.optString("place") ?: a.optString(i)
                    names.add(id)
                    placeMap[id]?.let { names.add(placeName(it)) }
                }
                q.isBlank() || names.any { it.contains(q, true) } || j.optString("service").contains(q, true)
            }
            listHost.removeAllViews()
            countText.text = "${rows.size} routes"
            if (rows.isEmpty()) {
                listHost.addView(AdminUi.emptyState(this@MainActivity, "No matching routes"))
                return
            }
            val listCard = AdminUi.card(this@MainActivity, paddingDp = 0, radiusDp = 16f)
            rows.forEachIndexed { idx, r ->
                val from = placeMap[r.fromId]?.let { placeName(it) } ?: r.fromId
                val to = placeMap[r.toId]?.let { placeName(it) } ?: r.toId
                val meta = r.time ?: "No time · ${r.id}"
                listCard.addView(AdminUi.listRow(this@MainActivity, "$from → $to", meta) {
                    editRoute(r, backAction = { routeListForCorrection() })
                })
                if (idx < rows.lastIndex) listCard.addView(AdminUi.hairline(this@MainActivity))
            }
            listHost.addView(listCard)
        }

        task { prepareData(); render("") }
        searchInput.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, st: Int, c: Int, a: Int) {}
            override fun onTextChanged(s: CharSequence?, st: Int, b: Int, c: Int) {
                lifecycleScope.launch { render(s.toString()) }
            }
            override fun afterTextChanged(e: Editable?) {}
        })
    }

    // -------------------------------------------------------------------------
    // Find Route
    // -------------------------------------------------------------------------

    private fun findRoute() {
        screen(
            tr("Find Route", "रूट खोजें", "ਰੂਟ ਲੱਭੋ"),
            true,
            "Search by a bus stand or choose both From and To. Matching stop times are shown and results are sorted by time."
        )
        val filterCard = AdminUi.card(this, paddingDp = 16, radiusDp = 16f)
        addTo(filterCard, AdminUi.fieldLabel(this, "Bus stand / stop"), 4)
        val busStand = AdminUi.input(this, "Any stop name")
        addTo(filterCard, busStand, 12)
        addTo(filterCard, AdminUi.fieldLabel(this, "From"), 4)
        val from = AdminUi.input(this, "Origin stop")
        addTo(filterCard, from, 12)
        addTo(filterCard, AdminUi.fieldLabel(this, "To"), 4)
        val to = AdminUi.input(this, "Destination stop")
        addTo(filterCard, to, 0)
        add(filterCard, 14)

        val results = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        add(results, 0)

        var searchJob: Job? = null
        suspend fun render() {
            val qStand = busStand.text.toString().trim()
            val qFrom = from.text.toString().trim()
            val qTo = to.text.toString().trim()
            val all = dao.allRoutes()
            val placeMap = dao.allPlaces().associateBy { it.id }
            fun nameOf(id: String) = placeMap[id]?.let { placeName(it) } ?: id

            results.removeAllViews()
            if (qStand.isBlank() && qFrom.isBlank() && qTo.isBlank()) {
                results.addView(AdminUi.emptyState(this@MainActivity, "Enter a search term", "Type a bus stand name, or enter From and To to find matching routes sorted by time."))
                return
            }

            val rows = all.mapNotNull { r ->
                val j = JSONObject(r.payload)
                val stops = mutableListOf<Pair<String, String>>()
                stops.add(r.fromId to j.optString("time").takeUnless { it == "null" }.orEmpty())
                val arr = j.optJSONArray("stops") ?: JSONArray()
                for (i in 0 until arr.length()) {
                    val s = arr.optJSONObject(i)
                    if (s != null) stops.add(s.optString("place") to s.optString("time").takeUnless { it == "null" }.orEmpty())
                    else stops.add(arr.optString(i) to "")
                }
                stops.add(r.toId to j.optString("arrive").takeUnless { it.isBlank() || it == "null" }.orEmpty())

                val standStop = if (qStand.isBlank()) null else stops.firstOrNull { (id, _) ->
                    nameOf(id).contains(qStand, true) || id.contains(qStand, true)
                }
                val fromStop = stops.first()
                val toStop = stops.last()
                val okStand = qStand.isBlank() || standStop != null
                val okFrom = qFrom.isBlank() || nameOf(r.fromId).contains(qFrom, true) || r.fromId.contains(qFrom, true)
                val okTo = qTo.isBlank() || nameOf(r.toId).contains(qTo, true) || r.toId.contains(qTo, true)
                if (!okStand || !okFrom || !okTo) return@mapNotNull null

                val times = mutableListOf<String>()
                if (standStop != null) times.add("Bus Stand (${nameOf(standStop.first)}): " + standStop.second.ifBlank { "Time not added" })
                if (qFrom.isNotBlank()) times.add("From (${nameOf(fromStop.first)}): " + fromStop.second.ifBlank { "Time not added" })
                if (qTo.isNotBlank()) times.add("To (${nameOf(toStop.first)}): " + toStop.second.ifBlank { "Time not added" })
                val sortVal = when {
                    qStand.isNotBlank() -> standStop?.second
                    qFrom.isNotBlank() -> fromStop.second
                    qTo.isNotBlank() -> toStop.second
                    else -> fromStop.second
                }
                Triple(r, times.joinToString(" · "), routeTimeMinutes(sortVal.orEmpty()))
            }.sortedWith(compareBy<Triple<RouteRow, String, Int?>> { it.third == null }.thenBy { it.third ?: Int.MAX_VALUE }.thenBy { it.first.id })

            addTo(results, AdminUi.label(this@MainActivity, "${rows.size} matching routes · sorted by time", 12f, AdminPalette.TEXT_MUTED, bold = true, tabular = true), 10)
            if (rows.isEmpty()) {
                results.addView(AdminUi.emptyState(this@MainActivity, "No matching route found", "Try a shorter stop name or check From and To."))
                return
            }
            rows.forEach { (r, timeInfo, _) ->
                val j = JSONObject(r.payload)
                val card = AdminUi.card(this@MainActivity, paddingDp = 15, radiusDp = 16f)
                addTo(card, AdminUi.label(this@MainActivity, "${nameOf(r.fromId)} → ${nameOf(r.toId)}", 15.5f, AdminPalette.TEXT_PRIMARY, bold = true), 4)
                addTo(card, AdminUi.label(this@MainActivity, "Route ID: ${r.id}", 11.5f, AdminPalette.TEXT_MUTED, mono = true), 3)
                if (timeInfo.isNotBlank()) addTo(card, AdminUi.label(this@MainActivity, timeInfo, 12f, AdminPalette.BRAND_900, bold = true, tabular = true), 3)
                val svc = j.optString("service").trim()
                if (svc.isNotBlank()) addTo(card, AdminUi.label(this@MainActivity, "Bus: $svc", 12f, AdminPalette.TEXT_BODY), 6)

                val actRow = LinearLayout(this@MainActivity).apply { orientation = LinearLayout.HORIZONTAL }
                actRow.addView(
                    AdminUi.secondaryButton(this@MainActivity, "View Route", compact = true) { routeDetail(r) },
                    LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(5) }
                )
                actRow.addView(
                    AdminUi.primaryButton(this@MainActivity, "Correct Route", compact = true) { editRoute(r, backAction = { findRoute() }) },
                    LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(5) }
                )
                card.addView(actRow, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })
                addTo(results, card, 10)
            }
        }

        fun schedule() {
            searchJob?.cancel()
            searchJob = lifecycleScope.launch {
                runCatching { render() }.onFailure {
                    results.removeAllViews()
                    results.addView(AdminUi.noticeBanner(this@MainActivity, "Could not search routes: ${it.message}", isError = true))
                }
            }
        }
        val watcher = object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, st: Int, c: Int, a: Int) {}
            override fun onTextChanged(s: CharSequence?, st: Int, b: Int, c: Int) { schedule() }
            override fun afterTextChanged(e: Editable?) {}
        }
        busStand.addTextChangedListener(watcher)
        from.addTextChangedListener(watcher)
        to.addTextChangedListener(watcher)
        task { prepareData(); render() }
    }

    // -------------------------------------------------------------------------
    // Route Detail & Timeline
    // -------------------------------------------------------------------------

    private fun buildRouteHero(title: String, service: String, departTime: String?, routeId: String, stopCount: Int): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(18), dp(20), dp(18))
            background = GradientDrawable(
                GradientDrawable.Orientation.LEFT_RIGHT,
                intArrayOf(AdminPalette.BRAND_950, AdminPalette.BRAND_900, AdminPalette.STOP_MID)
            ).apply { cornerRadius = dp(16).toFloat() }
            addView(AdminUi.label(this@MainActivity, title, 20f, Color.WHITE, bold = true))
            if (service.isNotBlank()) {
                addView(AdminUi.label(this@MainActivity, service, 13.5f, 0xFFDCE9F8.toInt()).apply {
                    setPadding(0, dp(4), 0, 0)
                })
            }
            val meta = listOfNotNull(
                departTime?.takeIf { it.isNotBlank() }?.let { "Departs at $it" },
                "ID: $routeId",
                "$stopCount stops"
            ).joinToString("  ·  ")
            addView(AdminUi.label(this@MainActivity, meta, 12f, 0xFFFFDF9B.toInt(), tabular = true).apply {
                setPadding(0, dp(8), 0, 0)
            })
        }
    }

    private fun buildTimelineCard(stops: List<Pair<String, String>>): LinearLayout {
        val timeline = AdminUi.card(this, paddingDp = 16, borderColor = AdminPalette.BORDER_WARM, radiusDp = 16f)
        addTo(timeline, AdminUi.label(this, "Route stop timeline", 12f, AdminPalette.TEXT_MUTED, bold = true), 10)
        stops.forEachIndexed { idx, (name, time) ->
            val first = idx == 0
            val last = idx == stops.lastIndex
            val color = when {
                first -> AdminPalette.STOP_START
                last -> AdminPalette.STOP_END
                else -> AdminPalette.STOP_MID
            }
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(0, dp(5), 0, dp(5))
            }
            row.addView(
                TextView(this).apply {
                    text = (idx + 1).toString()
                    gravity = Gravity.CENTER
                    textSize = 11.5f
                    fontFeatureSettings = "tnum"
                    typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
                    setTextColor(Color.WHITE)
                    background = GradientDrawable().apply {
                        shape = GradientDrawable.OVAL
                        setColor(color)
                    }
                },
                LinearLayout.LayoutParams(dp(30), dp(30)).apply { marginEnd = dp(12) }
            )
            row.addView(
                AdminUi.label(this, name, if (first || last) 15.5f else 14f, color, bold = first || last).apply {
                    maxLines = 2
                    ellipsize = TextUtils.TruncateAt.END
                },
                LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(8) }
            )
            row.addView(
                AdminUi.label(this, time.ifBlank { "—" }, 13f, color, bold = false, mono = true, tabular = true)
            )
            timeline.addView(row)
            if (!last) {
                timeline.addView(
                    View(this).apply { setBackgroundColor(AdminPalette.TIMELINE_LINE) },
                    LinearLayout.LayoutParams(dp(2), dp(14)).apply { leftMargin = dp(14) }
                )
            }
        }
        return timeline
    }

    private fun routeDetail(r: RouteRow) {
        task {
            val j = JSONObject(r.payload)
            val placeMap = dao.allPlaces().associateBy { it.id }
            val from = placeMap[r.fromId]?.let { placeName(it) } ?: r.fromId
            val to = placeMap[r.toId]?.let { placeName(it) } ?: r.toId
            val stops = mutableListOf<Pair<String, String>>()
            stops.add(from to j.optString("time").takeUnless { it == "null" }.orEmpty())
            val arr = j.optJSONArray("stops") ?: JSONArray()
            for (i in 0 until arr.length()) {
                val x = arr.optJSONObject(i)
                if (x != null) {
                    val pid = x.optString("place")
                    stops.add((placeMap[pid]?.let { placeName(it) } ?: pid) to x.optString("time").takeUnless { it == "null" }.orEmpty())
                } else {
                    val pid = arr.optString(i)
                    stops.add((placeMap[pid]?.let { placeName(it) } ?: pid) to "")
                }
            }
            stops.add(to to j.optString("arrive").takeUnless { it.isBlank() || it == "null" }.orEmpty())

            screen("$from → $to", true, "") { routeList() }
            val service = j.optString("service").ifBlank { j.optString("routeName") }
            add(buildRouteHero("$from → $to", service, r.time, r.id, stops.size), 14)
            add(buildTimelineCard(stops), 16)

            add(AdminUi.primaryButton(this@MainActivity, "Correct this route") {
                editRoute(r, backAction = { routeDetail(r) })
            }, 10)
            val split = LinearLayout(this@MainActivity).apply { orientation = LinearLayout.HORIZONTAL }
            split.addView(
                AdminUi.secondaryButton(this@MainActivity, "Copy Route") {
                    editRoute(r, copy = true, backAction = { routeDetail(r) })
                },
                LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(5) }
            )
            split.addView(
                AdminUi.secondaryButton(this@MainActivity, "Return Route") {
                    editRoute(r, copy = false, reverse = true, backAction = { routeDetail(r) })
                },
                LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(5) }
            )
            add(split, 10)
            add(AdminUi.dangerButton(this@MainActivity, "Delete route") {
                confirm("Move this route to Recycle Bin?") {
                    task {
                        val res = publishChange("route", r.id, "delete", j)
                        toast("Published successfully · revision ${res.optLong("revision")}")
                        prepareData()
                        routeList()
                    }
                }
            }, 0)
        }
    }

    // -------------------------------------------------------------------------
    // Add / Correction Route Editor & Preview
    // -------------------------------------------------------------------------

    private fun editRoute(
        old: RouteRow?,
        copy: Boolean = false,
        reverse: Boolean = false,
        prefill: List<JSONObject>? = null,
        reviewRequest: Pair<String, JSONObject>? = null,
        prefillService: String? = null,
        backAction: (() -> Unit)? = null
    ) {
        val isEditing = old != null && !copy && !reverse
        screen(
            if (isEditing) "Correction Route" else "Add Route",
            true,
            "Add times where known. At least one stop must have a valid time. Preview the route before publishing.",
            onBack = backAction
        )
        task {
            prepareData()
            val places = dao.allPlaces()
            if (places.size < 2) throw IllegalStateException("Add at least two bus stops first.")
            val oldJson = old?.let { JSONObject(it.payload) }
            val drafts = mutableListOf<JSONObject>()
            if (prefill != null) {
                drafts.addAll(prefill)
            } else if (oldJson != null) {
                val arr = oldJson.optJSONArray("stops") ?: JSONArray()
                val entries = mutableListOf<Pair<String, String>>()
                entries.add(oldJson.optString("from") to if (copy || reverse) "" else oldJson.optString("time").takeUnless { it == "null" }.orEmpty())
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i)
                    if (o != null) {
                        entries.add(o.optString("place") to if (copy || reverse) "" else o.optString("time").takeUnless { it == "null" }.orEmpty())
                    } else {
                        entries.add(arr.optString(i) to "")
                    }
                }
                entries.add(oldJson.optString("to") to if (copy || reverse) "" else oldJson.optString("arrive").takeUnless { it == "null" }.orEmpty())
                if (reverse) entries.reverse()
                entries.forEach { (id, tm) ->
                    val p = places.firstOrNull { it.id == id }
                    drafts.add(JSONObject().put("place_id", id).put("name", p?.let { placeName(it) } ?: id).put("time", tm))
                }
            } else {
                drafts.add(newStopDraft())
                drafts.add(newStopDraft())
            }

            val box = LinearLayout(this@MainActivity).apply { orientation = LinearLayout.VERTICAL }
            add(box, 12)
            add(AdminUi.fieldLabel(this@MainActivity, "Service / Bus Name (optional)"), 6)
            val service = AdminUi.input(
                this@MainActivity,
                "e.g. Rajasthan Roadways Express",
                prefillService ?: if (copy) "" else reviewRequest?.second?.optString("service_name")?.takeIf { it.isNotBlank() } ?: oldJson?.optString("service") ?: ""
            )
            add(service, 16)

            fun renderRows() {
                box.removeAllViews()
                addTo(box, AdminUi.secondaryButton(this@MainActivity, "+  Add Start", compact = true) {
                    drafts.add(0, newStopDraft())
                    renderRows()
                }, 10)

                drafts.forEachIndexed { idx, d ->
                    val first = idx == 0
                    val last = idx == drafts.lastIndex
                    val row = LinearLayout(this@MainActivity).apply {
                        orientation = LinearLayout.HORIZONTAL
                        gravity = Gravity.CENTER_VERTICAL
                        setPadding(dp(8), dp(7), dp(6), dp(7))
                        minimumHeight = dp(58)
                        background = AdminUi.roundedBg(AdminPalette.SAND_BG, 14f, AdminPalette.BORDER_WARM, dp(1), this@MainActivity)
                    }
                    val badgeColor = when {
                        first -> AdminPalette.STOP_START
                        last -> AdminPalette.STOP_END
                        else -> AdminPalette.BRAND_100
                    }
                    val badgeText = if (first || last) Color.WHITE else AdminPalette.BRAND_900
                    row.addView(
                        TextView(this@MainActivity).apply {
                            text = (idx + 1).toString()
                            gravity = Gravity.CENTER
                            textSize = 11.5f
                            typeface = Typeface.MONOSPACE
                            setTextColor(badgeText)
                            background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(badgeColor) }
                        },
                        LinearLayout.LayoutParams(dp(28), dp(28)).apply { marginEnd = dp(8) }
                    )

                    val name = AutoCompleteTextView(this@MainActivity).apply {
                        hint = if (first) "Start stop" else if (last) "Destination" else "Stop name"
                        threshold = 1
                        textSize = 14f
                        setTextColor(AdminPalette.TEXT_PRIMARY)
                        setHintTextColor(AdminPalette.TEXT_HINT)
                        setSingleLine(true)
                        setPadding(dp(4), 0, dp(4), 0)
                        setBackgroundColor(Color.TRANSPARENT)
                        setText(d.optString("name"), false)
                    }
                    val choices = places.filter { p ->
                        drafts.withIndex().none { (i, other) ->
                            other !== d && other.optString("place_id") == p.id &&
                                !(last && i == 0) && !(first && i == drafts.lastIndex)
                        }
                    }
                    name.setAdapter(ArrayAdapter(this@MainActivity, android.R.layout.simple_dropdown_item_1line, choices.map { placeName(it) }))
                    name.setOnItemClickListener { parent, _, pos, _ ->
                        val selectedName = parent.getItemAtPosition(pos)?.toString().orEmpty()
                        val p = choices.firstOrNull { placeName(it) == selectedName }
                        if (p == null) d.put("place_id", JSONObject.NULL).put("name", selectedName)
                        else d.put("place_id", p.id).put("name", placeName(p))
                    }
                    name.addTextChangedListener(object : TextWatcher {
                        override fun beforeTextChanged(s: CharSequence?, st: Int, c: Int, a: Int) {}
                        override fun onTextChanged(s: CharSequence?, st: Int, b: Int, c: Int) {
                            if (d.optString("name") != s.toString()) {
                                d.put("place_id", JSONObject.NULL).put("name", s.toString())
                            }
                        }
                        override fun afterTextChanged(e: Editable?) {}
                    })
                    row.addView(name, LinearLayout.LayoutParams(0, dp(44), 1f))

                    val currentTime = d.optString("time").takeUnless { it.isBlank() || it == "null" }
                    val timeChip = LinearLayout(this@MainActivity).apply {
                        orientation = LinearLayout.HORIZONTAL
                        gravity = Gravity.CENTER
                        setPadding(dp(7), dp(4), dp(7), dp(4))
                        background = AdminUi.rippleBg(
                            this@MainActivity,
                            if (currentTime == null) 0xFFF4F8FD.toInt() else AdminPalette.BRAND_50,
                            10f,
                            if (currentTime == null) 0xFFA9C3DF.toInt() else 0xFFB9CFE6.toInt(),
                            1,
                            0x22245B8F
                        )
                        isClickable = true
                        isFocusable = true
                        if (currentTime == null) {
                            addView(AdminIconView(this@MainActivity, AdminIcon.CLOCK, AdminPalette.BRAND_700), LinearLayout.LayoutParams(dp(18), dp(18)))
                        } else {
                            addView(AdminUi.label(this@MainActivity, currentTime, 12.5f, AdminPalette.BRAND_900, bold = true, mono = true, tabular = true))
                        }
                        contentDescription = currentTime ?: "Set time"
                        setOnClickListener {
                            val cal = Calendar.getInstance()
                            val parts = currentTime.orEmpty().split(":")
                            val h = parts.getOrNull(0)?.toIntOrNull() ?: cal.get(Calendar.HOUR_OF_DAY)
                            val m = parts.getOrNull(1)?.toIntOrNull() ?: cal.get(Calendar.MINUTE)
                            TimePickerDialog(this@MainActivity, { _, hh, mm ->
                                d.put("time", String.format(Locale.ROOT, "%02d:%02d", hh, mm))
                                renderRows()
                            }, h, m, true).apply {
                                setButton(AlertDialog.BUTTON_NEUTRAL, "Clear") { _, _ ->
                                    d.put("time", "")
                                    renderRows()
                                }
                            }.show()
                        }
                    }
                    row.addView(timeChip, LinearLayout.LayoutParams(dp(66), dp(38)).apply { marginStart = dp(5) })

                    val insertBtn = TextView(this@MainActivity).apply {
                        text = "+"
                        textSize = 18f
                        gravity = Gravity.CENTER
                        setTextColor(Color.WHITE)
                        background = AdminUi.rippleBg(this@MainActivity, AdminPalette.STOP_START, 10f, rippleColor = 0x33FFFFFF)
                        isClickable = true
                        setOnClickListener {
                            drafts.add(idx + 1, newStopDraft())
                            renderRows()
                        }
                    }
                    row.addView(insertBtn, LinearLayout.LayoutParams(dp(32), dp(36)).apply { marginStart = dp(5) })

                    val menuBtn = TextView(this@MainActivity).apply {
                        text = "⋮"
                        textSize = 19f
                        gravity = Gravity.CENTER
                        setTextColor(AdminPalette.TEXT_SECONDARY)
                        setOnClickListener {
                            AlertDialog.Builder(this@MainActivity)
                                .setItems(arrayOf("Move Up", "Move Down", "Remove Stop")) { _, which ->
                                    when (which) {
                                        0 -> if (idx > 0) {
                                            val x = drafts.removeAt(idx); drafts.add(idx - 1, x)
                                        }
                                        1 -> if (idx < drafts.lastIndex) {
                                            val x = drafts.removeAt(idx); drafts.add(idx + 1, x)
                                        }
                                        2 -> if (drafts.size > 2) drafts.removeAt(idx) else toast("At least two stops required")
                                    }
                                    renderRows()
                                }.show()
                        }
                    }
                    row.addView(menuBtn, LinearLayout.LayoutParams(dp(26), dp(36)).apply { marginStart = dp(2) })
                    addTo(box, row, 7)
                }

                addTo(box, AdminUi.secondaryButton(this@MainActivity, "+  Add Stop at End", compact = true) {
                    drafts.add(newStopDraft())
                    renderRows()
                }, 0)
            }

            renderRows()
            val stableRouteId = old?.id?.takeIf { !copy && !reverse } ?: ("r_" + UUID.randomUUID().toString().replace("-", ""))
            add(AdminUi.primaryButton(this@MainActivity, "Preview Route  →") {
                val re = Regex("^([01]\\d|2[0-3]):[0-5]\\d$")
                if (drafts.size < 2 || drafts.any { it.optString("name").isBlank() }) {
                    toast("Enter all stops before previewing.")
                    return@primaryButton
                }
                // Duplicate stop check allowing only circular first/last endpoints
                val seen = mutableMapOf<String, Int>()
                for (i in drafts.indices) {
                    val key = drafts[i].optString("place_id").takeUnless { it.isBlank() || it == "null" }
                        ?: normalizePlaceText(drafts[i].optString("name"))
                    val prev = seen[key]
                    if (prev != null && !(prev == 0 && i == drafts.lastIndex)) {
                        toast("Duplicate stop detected: ${drafts[i].optString("name")}")
                        return@primaryButton
                    }
                    seen[key] = i
                }
                if (drafts.none { re.matches(it.optString("time")) }) {
                    toast("Enter all stops and at least one valid time.")
                    return@primaryButton
                }

                val snapDrafts = drafts.map { JSONObject(it.toString()) }
                val svcText = service.text.toString()
                screen(
                    "Route Preview",
                    true,
                    "Preview the complete passenger-facing route before publishing."
                ) {
                    editRoute(old, copy, reverse, snapDrafts, reviewRequest, svcText, backAction)
                }
                val fromName = snapDrafts.first().optString("name")
                val toName = snapDrafts.last().optString("name")
                add(buildRouteHero("$fromName → $toName", svcText.trim(), snapDrafts.first().optString("time"), stableRouteId, snapDrafts.size), 14)
                add(buildTimelineCard(snapDrafts.map { it.optString("name") to it.optString("time") }), 16)

                val row = LinearLayout(this@MainActivity).apply { orientation = LinearLayout.HORIZONTAL }
                row.addView(
                    AdminUi.secondaryButton(this@MainActivity, "Back to Edit") {
                        editRoute(old, copy, reverse, snapDrafts, reviewRequest, svcText, backAction)
                    },
                    LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(5) }
                )
                row.addView(
                    AdminUi.primaryButton(this@MainActivity, "Publish Route") {
                        publishDraftRoute(old, snapDrafts, svcText, reviewRequest, stableRouteId)
                    },
                    LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(5) }
                )
                add(row, 0)
            }, 0)
        }
    }

    private fun publishDraftRoute(
        old: RouteRow?,
        drafts: List<JSONObject>,
        service: String,
        reviewRequest: Pair<String, JSONObject>? = null,
        stableRouteId: String
    ) {
        if (routePublishInFlight) return
        routePublishInFlight = true
        task {
            try {
                val places = dao.allPlaces()
                val re = Regex("^([01]\\d|2[0-3]):[0-5]\\d$")
                if (drafts.size < 2) throw IllegalStateException("At least two stops are required.")
                if (drafts.any { it.optString("name").isBlank() }) throw IllegalStateException("Enter a name for every stop.")
                val createdPlaces = linkedMapOf<String, JSONObject>()
                val resolved = mutableListOf<PlaceRow>()
                drafts.forEach { d ->
                    val stopName = d.optString("name").trim()
                    val existing = resolvePlaceByName(stopName, places)
                        ?: places.firstOrNull { it.id == d.optString("place_id") }
                    val place = existing ?: run {
                        val normalized = normalizePlaceText(stopName)
                        val duplicate = resolved.firstOrNull { p ->
                            val names = JSONObject(p.names)
                            listOf(names.optString("en"), names.optString("hi"), names.optString("pa"), p.id)
                                .any { it.isNotBlank() && normalizePlaceText(it) == normalized }
                        }
                        if (duplicate != null) duplicate else {
                            val retryId = d.optString("place_id").takeIf { it.isNotBlank() && it != "null" }
                            val id = retryId ?: ("place_" + stopName.lowercase(Locale.ROOT).replace(Regex("[^a-z0-9]+"), "_").trim('_').take(65).ifBlank { "place" } + "_" + UUID.randomUUID().toString().replace("-", "").take(8))
                            val language = when {
                                stopName.any { Character.UnicodeScript.of(it.code) == Character.UnicodeScript.DEVANAGARI } -> "hi"
                                stopName.any { Character.UnicodeScript.of(it.code) == Character.UnicodeScript.GURMUKHI } -> "pa"
                                else -> "en"
                            }
                            val names = JSONObject().put(language, stopName)
                            val placePayload = JSONObject().put("id", id).put("kind", "place").put("name", names).put("aliases", JSONArray())
                            createdPlaces[id] = placePayload
                            d.put("place_id", id)
                            PlaceRow(id, "place", names.toString(), payload = placePayload.toString())
                        }
                    }
                    d.put("place_id", place.id)
                    resolved.add(place)
                }
                val ids = resolved.map { it.id }
                if (ids.distinct().size < 2) throw IllegalStateException("A route must contain at least two different bus stops.")
                if (drafts.none { re.matches(it.optString("time")) }) throw IllegalStateException("At least one valid time is required.")
                val payload = JSONObject(old?.payload ?: "{}")
                    .put("id", stableRouteId)
                    .put("from", ids.first())
                    .put("to", ids.last())
                    .put("time", drafts.first().optString("time").takeIf { re.matches(it) } ?: JSONObject.NULL)
                    .put("arrive", drafts.last().optString("time").takeIf { re.matches(it) } ?: JSONObject.NULL)
                    .put("service", service.trim())
                    .put("stops", JSONArray().apply {
                        resolved.drop(1).dropLast(1).forEachIndexed { idx, p ->
                            put(JSONObject().put("place", p.id).put("time", drafts[idx + 1].optString("time").takeIf { re.matches(it) } ?: JSONObject.NULL))
                        }
                    })
                val changes = JSONArray()
                createdPlaces.forEach { (id, placePayload) ->
                    changes.put(JSONObject().put("entity_type", "place").put("entity_id", id).put("operation", "upsert").put("payload", placePayload))
                }
                changes.put(JSONObject().put("entity_type", "route").put("entity_id", stableRouteId).put("operation", "upsert").put("payload", payload))
                val res = publishSharedChanges(changes)
                var approvalWarning = ""
                if (reviewRequest != null) {
                    try {
                        api.publish(JSONObject().put("action", "review-status").put("table", reviewRequest.first).put("id", reviewRequest.second.optString("id")).put("status", "approved"))
                    } catch (_: Exception) {
                        approvalWarning = " Route is published, but request approval failed. Reopen Review Center; do not publish the route again."
                    }
                }
                toast((if (reviewRequest != null) "Route published" else "Published") + " · revision ${res.optLong("revision")}$approvalWarning")
                runCatching { prepareData() }
                if (reviewRequest != null && approvalWarning.isBlank()) reviews() else if (reviewRequest == null) home()
            } finally {
                routePublishInFlight = false
            }
        }
    }

    private fun editReviewRoute(table: String, item: JSONObject) {
        task {
            prepareData()
            val places = dao.allPlaces()
            val isCorrection = table == "correction_submissions"
            val raw = item.optJSONArray(if (isCorrection) "proposed_stops" else "stops") ?: JSONArray()
            val drafts = mutableListOf<JSONObject>()
            fun addDraft(pidValue: String, nameValue: String, timeValue: String) {
                val pid = pidValue.takeUnless { it.isBlank() || it == "null" }.orEmpty()
                val name = nameValue.takeUnless { it == "null" }.orEmpty()
                val place = places.firstOrNull { it.id == pid } ?: places.firstOrNull { p ->
                    val names = JSONObject(p.names)
                    val payload = JSONObject(p.payload)
                    val aliases = payload.optJSONArray("aliases")
                    val candidates = mutableListOf(names.optString("en"), names.optString("hi"), names.optString("pa"))
                    if (aliases != null) for (i in 0 until aliases.length()) candidates.add(aliases.optString(i))
                    candidates.any { it.isNotBlank() && normalizePlaceText(it) == normalizePlaceText(name) }
                }
                val display = place?.let { placeName(it) } ?: name.ifBlank { pid }
                if (display.isNotBlank() && display != "null") {
                    drafts.add(JSONObject().put("place_id", place?.id ?: JSONObject.NULL).put("name", display).put("time", timeValue.takeUnless { it == "null" }.orEmpty()))
                }
            }
            for (i in 0 until raw.length()) {
                val o = raw.optJSONObject(i)
                if (o == null) addDraft(raw.optString(i), raw.optString(i), "")
                else {
                    val pid = o.optString("place").takeUnless { it.isBlank() || it == "null" }
                        ?: o.optString("place_id").takeUnless { it.isBlank() || it == "null" }.orEmpty()
                    val names = o.optJSONObject("names") ?: JSONObject()
                    val name = o.optString("name").ifBlank { o.optString("place_name").ifBlank { names.optString("en").ifBlank { names.optString("hi").ifBlank { names.optString("pa") } } } }
                    addDraft(pid, name, o.optString("time"))
                }
            }
            val old = if (isCorrection) dao.allRoutes().firstOrNull { it.id == item.optString("route_id") } else null
            if (drafts.size < 2 && old != null) {
                val j = JSONObject(old.payload)
                val a = j.optJSONArray("stops") ?: JSONArray()
                val ids = mutableListOf(j.optString("from"))
                for (i in 0 until a.length()) a.optJSONObject(i)?.optString("place")?.let { ids.add(it) }
                ids.add(j.optString("to"))
                drafts.clear()
                ids.forEachIndexed { idx, id ->
                    val p = places.firstOrNull { it.id == id }
                    val tm = when (idx) {
                        0 -> j.optString("time").takeUnless { it == "null" }.orEmpty()
                        ids.lastIndex -> j.optString("arrive").takeUnless { it == "null" }.orEmpty()
                        else -> a.optJSONObject(idx - 1)?.optString("time")?.takeUnless { it == "null" }.orEmpty()
                    }
                    addDraft(id, p?.let { placeName(it) } ?: id, tm)
                }
            }
            if (drafts.size < 2) {
                val from = item.optString("from_text").ifBlank { item.optString("from_id") }
                val to = item.optString("to_text").ifBlank { item.optString("to_id") }
                if (drafts.isEmpty() && from.isNotBlank()) addDraft(item.optString("from_id"), from, item.optString("start_time"))
                if (drafts.size < 2 && to.isNotBlank()) addDraft(item.optString("to_id"), to, "")
            }
            if (drafts.size < 2) throw IllegalStateException("This request does not contain enough route details to open the editor.")
            editRoute(old, prefill = drafts, reviewRequest = table to item, backAction = { reviews() })
        }
    }

    // -------------------------------------------------------------------------
    // Bus Stop List, Detail, Add / Correction, Preview
    // -------------------------------------------------------------------------

    private fun placeList() {
        screen(tr("Bus Stop List", "बस स्टॉप सूची", "ਬੱਸ ਸਟਾਪ ਸੂਚੀ"), true, "Browse, search, edit, or delete bus stops in the master dataset.")
        val q = AdminUi.input(this, "Search stops by EN, HI, PA name or ID")
        add(q, 10)
        val countLabel = AdminUi.label(this, "", 12f, AdminPalette.TEXT_MUTED, bold = true, tabular = true)
        add(countLabel, 10)
        val listHost = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        add(listHost, 0)

        suspend fun render(query: String) {
            val rows = dao.allPlaces().filter { it.id.contains(query, true) || it.names.contains(query, true) }
            listHost.removeAllViews()
            countLabel.text = "${rows.size} bus stops"
            if (rows.isEmpty()) {
                listHost.addView(AdminUi.emptyState(this@MainActivity, "No matching bus stops", "Try a shorter search query."))
                return
            }
            val listCard = AdminUi.card(this@MainActivity, paddingDp = 0, radiusDp = 16f)
            rows.forEachIndexed { idx, p ->
                val names = JSONObject(p.names)
                val meta = listOf(names.optString("hi"), names.optString("pa"), "ID: ${p.id}")
                    .filter { it.isNotBlank() }.joinToString(" · ")
                listCard.addView(AdminUi.listRow(this@MainActivity, placeName(p), meta) { showPlaceDetail(p) })
                if (idx < rows.lastIndex) listCard.addView(AdminUi.hairline(this@MainActivity))
            }
            listHost.addView(listCard)
        }

        task { prepareData(); render("") }
        q.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, st: Int, c: Int, a: Int) {}
            override fun onTextChanged(s: CharSequence?, st: Int, b: Int, c: Int) {
                lifecycleScope.launch { render(s.toString()) }
            }
            override fun afterTextChanged(e: Editable?) {}
        })
    }

    private fun showPlaceDetail(p: PlaceRow) {
        task {
            val names = JSONObject(p.names)
            val blocking = dao.allRoutes().filter { r ->
                val j = JSONObject(r.payload)
                j.optString("from") == p.id || j.optString("to") == p.id ||
                    (j.optJSONArray("stops")?.let { a ->
                        (0 until a.length()).any { a.optJSONObject(it)?.optString("place") == p.id }
                    } ?: false)
            }
            screen(placeName(p), true, "Bus stop details") { placeList() }
            val kindLabel = when (p.kind) {
                "stand" -> "Bus Stand"; "village" -> "Village"; "city" -> "City"; "other" -> "Other Place"; else -> p.kind
            }
            val card = AdminUi.card(this@MainActivity, paddingDp = 16, radiusDp = 16f)
            fun addField(k: String, v: String, mono: Boolean = false) {
                addTo(card, AdminUi.label(this@MainActivity, k, 11.5f, AdminPalette.TEXT_MUTED, bold = true), 2)
                addTo(card, AdminUi.label(this@MainActivity, v.ifBlank { "—" }, 14f, AdminPalette.TEXT_PRIMARY, mono = mono).apply {
                    setTextIsSelectable(mono)
                }, 10)
            }
            addField("Type", kindLabel)
            card.addView(AdminUi.hairline(this@MainActivity))
            card.addView(View(this@MainActivity), LinearLayout.LayoutParams(-1, dp(10)))
            addField("English", names.optString("en"))
            addField("Hindi", names.optString("hi"))
            addField("Punjabi", names.optString("pa"))
            addField("Place ID", p.id, mono = true)
            add(card, 14)

            if (blocking.isNotEmpty()) {
                add(
                    AdminUi.noticeBanner(
                        this@MainActivity,
                        "Referenced by ${blocking.size} route(s) — cannot be deleted:\n${blocking.joinToString { it.id }}",
                        isWarning = true
                    ),
                    14
                )
            }

            add(AdminUi.primaryButton(this@MainActivity, "Correction / Edit Stop") {
                editPlace(p, backAction = { placeList() })
            }, 10)
            val delBtn = AdminUi.dangerButton(this@MainActivity, "Delete this stop") {
                if (blocking.isNotEmpty()) {
                    toast("Cannot delete this stop: " + blocking.joinToString { it.id })
                } else {
                    confirm("Move this stop to Recycle Bin?") {
                        task {
                            val res = publishChange("place", p.id, "delete", JSONObject(p.payload))
                            toast("Published successfully · revision ${res.optLong("revision")}")
                            prepareData()
                            placeList()
                        }
                    }
                }
            }
            delBtn.isEnabled = blocking.isEmpty()
            if (blocking.isNotEmpty()) delBtn.alpha = 0.55f
            add(delBtn, 0)
        }
    }

    private fun editPlace(
        old: PlaceRow?,
        prefillKind: Int? = null,
        prefillEn: String? = null,
        prefillHi: String? = null,
        prefillPa: String? = null,
        backAction: (() -> Unit)? = null
    ) {
        screen(
            if (old == null) "Add Bus Stop" else "Correction Bus Stop",
            true,
            "Provide English, Hindi, or Punjabi names. On correction, blank translations preserve existing values.",
            onBack = backAction
        )
        val labels = listOf("Bus Stand", "Village", "City", "Other Place")
        val card = AdminUi.card(this, paddingDp = 16, radiusDp = 16f)
        addTo(card, AdminUi.fieldLabel(this, "Select place type"), 6)
        val kind = AdminUi.spinner(this, labels, prefillKind ?: when (old?.kind) { "stand" -> 0; "village" -> 1; "city" -> 2; else -> 3 })
        addTo(card, kind, 14)

        val n = JSONObject(old?.names ?: "{}")
        addTo(card, AdminUi.fieldLabel(this, "English"), 4)
        val en = AdminUi.input(this, "English name", prefillEn ?: n.optString("en"))
        addTo(card, en, 12)
        addTo(card, AdminUi.fieldLabel(this, "Hindi"), 4)
        val hi = AdminUi.input(this, "हिन्दी नाम", prefillHi ?: n.optString("hi"))
        addTo(card, hi, 12)
        addTo(card, AdminUi.fieldLabel(this, "Punjabi"), 4)
        val pa = AdminUi.input(this, "ਪੰਜਾਬੀ ਨਾਮ", prefillPa ?: n.optString("pa"))
        addTo(card, pa, 16)

        addTo(card, AdminUi.primaryButton(this, "Preview") {
            val enV = en.text.toString().trim()
            val hiV = hi.text.toString().trim()
            val paV = pa.text.toString().trim()
            if (enV.isBlank() && hiV.isBlank() && paV.isBlank()) {
                toast("Enter at least one name")
                return@primaryButton
            }
            val kIdx = kind.selectedItemPosition
            screen("Bus Stop Preview", true, "") {
                editPlace(old, kIdx, enV, hiV, paV, backAction)
            }
            val pCard = AdminUi.card(this, paddingDp = 16, radiusDp = 16f)
            addTo(pCard, AdminUi.label(this, labels[kIdx], 12f, AdminPalette.BRAND_700, bold = true), 10)
            addTo(pCard, AdminUi.label(this, "English: ${enV.ifBlank { "—" }}", 15f, AdminPalette.TEXT_PRIMARY, bold = true), 6)
            addTo(pCard, AdminUi.label(this, "Hindi: ${hiV.ifBlank { "—" }}", 14f, AdminPalette.TEXT_BODY), 6)
            addTo(pCard, AdminUi.label(this, "Punjabi: ${paV.ifBlank { "—" }}", 14f, AdminPalette.TEXT_BODY), 0)
            add(pCard, 16)
            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            row.addView(AdminUi.secondaryButton(this, "Back to Edit") { editPlace(old, kIdx, enV, hiV, paV, backAction) }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(5) })
            row.addView(AdminUi.primaryButton(this, "Publish") { savePlace(old, kIdx, enV, hiV, paV) }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(5) })
            add(row, 0)
        }, 0)
        add(card, 0)
    }

    private fun savePlace(old: PlaceRow?, kindIndex: Int, en: String, hi: String, pa: String) {
        task {
            if (en.isBlank() && hi.isBlank() && pa.isBlank()) throw IllegalStateException("At least one name is required")
            val source = en.ifBlank { hi.ifBlank { pa } }
            val slug = source.lowercase(Locale.ROOT).replace(Regex("[^a-z0-9]+"), "_").trim('_').take(65).ifBlank { "place" }
            val id = old?.id ?: ("${slug}_" + UUID.randomUUID().toString().replace("-", "").take(8))
            val payload = JSONObject(old?.payload ?: "{}")
            val names = payload.optJSONObject("name") ?: JSONObject()
            if (en.isNotBlank()) names.put("en", en)
            if (hi.isNotBlank()) names.put("hi", hi)
            if (pa.isNotBlank()) names.put("pa", pa)
            val kind = listOf("stand", "village", "city", "other")[kindIndex]
            payload.put("id", id).put("kind", kind).put("name", names)
            val res = publishChange("place", id, "upsert", payload)
            toast("Published successfully · revision ${res.optLong("revision")}")
            prepareData()
            placeList()
        }
    }

    // -------------------------------------------------------------------------
    // Advertisement Tab
    // -------------------------------------------------------------------------

    private fun advertisementTab() {
        val headerRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val titleCol = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        titleCol.addView(AdminUi.label(this, "Advertisement", 18f, AdminPalette.TEXT_PRIMARY, bold = true))
        titleCol.addView(AdminUi.label(this, "Manage the in-app campaign poster and Start.io ad placements.", 12f, AdminPalette.TEXT_MUTED))
        headerRow.addView(titleCol, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(8) })
        headerRow.addView(AdminUi.secondaryButton(this, "Refresh", compact = true) {
            task { adConfig = api.loadAdSettings(); home("advertisement") }
        })
        add(headerRow, 14)

        val host = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        add(host, 0)
        host.addView(AdminUi.label(this, "Loading advertisement settings…", 13f, AdminPalette.TEXT_MUTED))

        task {
            adConfig = api.loadAdSettings()
            renderAdvertisement(host)
        }
    }

    private fun renderAdvertisement(host: LinearLayout) {
        host.removeAllViews()
        val my = adConfig.optJSONObject("my") ?: JSONObject()
        val start = adConfig.optJSONObject("startio") ?: JSONObject()

        val myCard = AdminUi.card(this, paddingDp = 16, radiusDp = 16f)
        addTo(myCard, AdminUi.label(this, "My Advertisement", 16f, AdminPalette.TEXT_PRIMARY, bold = true), 2)
        addTo(myCard, AdminUi.label(this, "A dismissible promotional poster shown inside the app.", 12f, AdminPalette.TEXT_MUTED), 12)

        var enabled = my.optBoolean("enabled", false)
        addTo(myCard, AdminUi.toggleRow(this, "Enable campaign", enabled) { enabled = it }, 10)

        addTo(myCard, AdminUi.fieldLabel(this, "Campaign category"), 4)
        val category = AdminUi.spinner(
            this,
            listOf("General promotion", "Bus Route", "Bus Operator / Book Bus"),
            when (my.optString("category", "general")) { "bus_route" -> 1; "bus_operator" -> 2; else -> 0 }
        )
        addTo(myCard, category, 12)

        addTo(myCard, AdminUi.fieldLabel(this, "Close button delay"), 4)
        val delay = AdminUi.spinner(this, listOf("2 seconds", "3 seconds", "4 seconds"), (my.optInt("close_delay", 3) - 2).coerceIn(0, 2))
        addTo(myCard, delay, 12)

        addTo(myCard, AdminUi.fieldLabel(this, "Poster image URL", "Recommended: 1080 × 1350 px (4:5), JPG, PNG or WebP, max 8 MB."), 4)
        val poster = AdminUi.input(this, "https://...", my.optString("poster_url"))
        posterUrlField = poster
        addTo(myCard, poster, 8)
        addTo(myCard, AdminUi.secondaryButton(this, "Upload poster photo", compact = true) { posterPicker.launch("image/*") }, 10)

        val preview = ImageView(this).apply {
            adjustViewBounds = true
            scaleType = ImageView.ScaleType.FIT_CENTER
            visibility = if (poster.text.isBlank()) View.GONE else View.VISIBLE
            setBackgroundColor(AdminPalette.CANVAS)
            setPadding(dp(8), dp(8), dp(8), dp(8))
        }
        posterPreview = preview
        addTo(myCard, preview, 8)

        val deletePosterBtn = AdminUi.dangerButton(this, "Delete uploaded poster", compact = true) {
            confirm("Delete the saved campaign poster and clear its URL?") {
                task {
                    api.deleteAdPoster(poster.text.toString().trim())
                    poster.setText("")
                    preview.setImageDrawable(null)
                    preview.visibility = View.GONE
                    posterDeleteBtn?.visibility = View.GONE
                    toast("Poster deleted and campaign URL cleared.")
                }
            }
        }.apply { visibility = if (poster.text.isBlank()) View.GONE else View.VISIBLE }
        posterDeleteBtn = deletePosterBtn
        addTo(myCard, deletePosterBtn, 12)

        if (poster.text.isNotBlank()) {
            task {
                val bmp = runCatching {
                    withContext(Dispatchers.IO) {
                        URL(poster.text.toString()).openStream().use { BitmapFactory.decodeStream(it) }
                    }
                }.getOrNull()
                if (bmp != null) preview.setImageBitmap(bmp)
            }
        }

        addTo(myCard, AdminUi.fieldLabel(this, "Campaign start date (YYYY-MM-DD)"), 4)
        val startDate = AdminUi.input(this, "2026-11-22", my.optString("start_date"))
        addTo(myCard, startDate, 10)
        addTo(myCard, AdminUi.fieldLabel(this, "Campaign end date (YYYY-MM-DD)"), 4)
        val endDate = AdminUi.input(this, "2026-12-31", my.optString("end_date"))
        addTo(myCard, endDate, 14)

        addTo(myCard, AdminUi.hairline(this), 12)
        addTo(myCard, AdminUi.label(this, "Campaign actions", 14f, AdminPalette.TEXT_PRIMARY, bold = true), 2)
        addTo(myCard, AdminUi.label(this, "Choose which action buttons appear with the poster.", 12f, AdminPalette.TEXT_MUTED), 8)

        var checkRoute = my.optBoolean("check_route_enabled", false)
        var call = my.optBoolean("call_enabled", false)
        var link = my.optBoolean("link_enabled", false)
        addTo(myCard, AdminUi.toggleRow(this, "Show route / booking button", checkRoute) { checkRoute = it }, 6)
        addTo(myCard, AdminUi.fieldLabel(this, "Target listing ID (optional)"), 4)
        val targetId = AdminUi.input(this, "Route or operator ID", my.optString("target_id", my.optString("route_id")))
        addTo(myCard, targetId, 10)
        addTo(myCard, AdminUi.toggleRow(this, "Show Call button", call) { call = it }, 6)
        addTo(myCard, AdminUi.fieldLabel(this, "Call phone number"), 4)
        val phone = AdminUi.input(this, "+91...", my.optString("phone"))
        addTo(myCard, phone, 10)
        addTo(myCard, AdminUi.toggleRow(this, "Show custom link button", link) { link = it }, 6)
        addTo(myCard, AdminUi.fieldLabel(this, "Custom link URL"), 4)
        val url = AdminUi.input(this, "https://...", my.optString("url"))
        addTo(myCard, url, 10)
        addTo(myCard, AdminUi.fieldLabel(this, "Custom link button label"), 4)
        val linkLabel = AdminUi.input(this, "Learn more", my.optString("link_label", "Learn more"))
        addTo(myCard, linkLabel, 14)

        addTo(myCard, AdminUi.primaryButton(this, "Save My Advertisement") {
            task {
                val pVal = poster.text.toString().trim()
                if (enabled && pVal.isBlank()) throw IllegalStateException("Upload or enter a poster URL before enabling the campaign.")
                if (startDate.text.isNotBlank() && endDate.text.isNotBlank() && endDate.text.toString() < startDate.text.toString()) {
                    throw IllegalStateException("Campaign end date must be on/after start date.")
                }
                if (checkRoute && targetId.text.isBlank()) throw IllegalStateException("Choose a listed target for the selected campaign category.")
                if (call && phone.text.isBlank()) throw IllegalStateException("Enter a phone number for Call.")
                if (link && !url.text.toString().trim().matches(Regex("^https?://.+", RegexOption.IGNORE_CASE))) {
                    throw IllegalStateException("Enter a valid http:// or https:// URL.")
                }
                val m = JSONObject(my.toString())
                    .put("enabled", enabled)
                    .put("category", listOf("general", "bus_route", "bus_operator")[category.selectedItemPosition])
                    .put("poster_url", pVal)
                    .put("start_date", startDate.text.toString().trim())
                    .put("end_date", endDate.text.toString().trim())
                    .put("close_delay", delay.selectedItemPosition + 2)
                    .put("check_route_enabled", checkRoute)
                    .put("target_id", targetId.text.toString().trim())
                    .put("route_id", targetId.text.toString().trim())
                    .put("call_enabled", call)
                    .put("phone", phone.text.toString().trim())
                    .put("link_enabled", link)
                    .put("url", url.text.toString().trim())
                    .put("link_label", linkLabel.text.toString().trim())
                adConfig.put("my", m)
                api.saveAdSettings(adConfig)
                toast("My Advertisement settings saved")
            }
        }, 0)
        addTo(host, myCard, 14)

        val stCard = AdminUi.card(this, paddingDp = 16, radiusDp = 16f)
        addTo(stCard, AdminUi.label(this, "Start.io Ads", 16f, AdminPalette.TEXT_PRIMARY, bold = true), 2)
        addTo(stCard, AdminUi.label(this, "Configure the Start.io app ID and ad placement toggles.", 12f, AdminPalette.TEXT_MUTED), 12)
        addTo(stCard, AdminUi.fieldLabel(this, "Start.io App ID"), 4)
        val appId = AdminUi.input(this, "Enter Start.io App ID", start.optString("app_id"))
        addTo(stCard, appId, 10)

        var banner = start.optBoolean("banner_enabled", false)
        var mainBanner = start.optBoolean("main_banner_enabled", false)
        var bookBanner = start.optBoolean("book_bus_banner_enabled", false)
        var nativeAd = start.optBoolean("native_enabled", false)
        var resultsNative = start.optBoolean("results_native_enabled", false)
        var full = start.optBoolean("fullscreen_enabled", false)

        addTo(stCard, AdminUi.toggleRow(this, "Enable banner ads", banner) { banner = it }, 2)
        addTo(stCard, AdminUi.toggleRow(this, "Main screen banner", mainBanner) { mainBanner = it }, 2)
        addTo(stCard, AdminUi.toggleRow(this, "Book Bus screen banner", bookBanner) { bookBanner = it }, 2)
        addTo(stCard, AdminUi.toggleRow(this, "Enable native ads", nativeAd) { nativeAd = it }, 2)
        addTo(stCard, AdminUi.toggleRow(this, "Native ads in search results", resultsNative) { resultsNative = it }, 2)
        addTo(stCard, AdminUi.toggleRow(this, "Enable full-screen ads", full) { full = it }, 10)

        addTo(stCard, AdminUi.fieldLabel(this, "Show full-screen ad after how many bus actions"), 4)
        val busEvery = AdminUi.input(this, "4", start.optInt("bus_every", 4).toString()).apply { inputType = InputType.TYPE_CLASS_NUMBER }
        addTo(stCard, busEvery, 10)
        addTo(stCard, AdminUi.fieldLabel(this, "Full-screen frequency counter"), 4)
        val fullEvery = AdminUi.input(this, "5", start.optInt("fullscreen_every", 5).toString()).apply { inputType = InputType.TYPE_CLASS_NUMBER }
        addTo(stCard, fullEvery, 10)
        addTo(stCard, AdminUi.noticeBanner(this, "Ads serve only after the Android app build includes the matching Start.io SDK and placement IDs.", isWarning = true), 12)
        addTo(stCard, AdminUi.primaryButton(this, "Save Start.io Settings") {
            task {
                val st = JSONObject(start.toString())
                    .put("app_id", appId.text.toString().trim())
                    .put("banner_enabled", banner)
                    .put("main_banner_enabled", mainBanner)
                    .put("book_bus_banner_enabled", bookBanner)
                    .put("native_enabled", nativeAd)
                    .put("results_native_enabled", resultsNative)
                    .put("fullscreen_enabled", full)
                    .put("bus_every", busEvery.text.toString().toIntOrNull()?.coerceIn(1, 100) ?: 4)
                    .put("fullscreen_every", fullEvery.text.toString().toIntOrNull()?.coerceIn(1, 100) ?: 5)
                adConfig.put("startio", st)
                api.saveAdSettings(adConfig)
                toast("Start.io settings saved")
            }
        }, 0)
        addTo(host, stCard, 0)
    }

    // -------------------------------------------------------------------------
    // Analytics Tab
    // -------------------------------------------------------------------------

    private fun analyticsTab() {
        add(AdminUi.label(this, "Analytics & Stats", 18f, AdminPalette.TEXT_PRIMARY, bold = true), 2)
        add(AdminUi.label(this, "Live report from recorded app events in Supabase.", 12f, AdminPalette.TEXT_MUTED), 12)

        val controls = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val period = AdminUi.spinner(this, listOf("Today", "Last 7 days", "Last 30 days", "All recorded"), 1)
        controls.addView(period, LinearLayout.LayoutParams(0, dp(44), 1f).apply { marginEnd = dp(8) })
        val contentHost = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        controls.addView(AdminUi.secondaryButton(this, "Refresh", compact = true) {
            renderAnalytics(period.selectedItemPosition, contentHost)
        })
        add(controls, 14)
        add(contentHost, 0)
        renderAnalytics(1, contentHost)
    }

    private fun renderAnalytics(period: Int, host: LinearLayout) {
        host.removeAllViews()
        host.addView(AdminUi.label(this, "Loading analytics…", 13f, AdminPalette.TEXT_MUTED))
        task {
            val all = api.analyticsEvents()
            val now = System.currentTimeMillis()
            val days = when (period) { 0 -> 1; 1 -> 7; 2 -> 30; else -> 0 }
            val cutoff = if (days == 0) 0L else now - days * 86_400_000L
            val allRows = (0 until all.length()).mapNotNull { all.optJSONObject(it) }
            val events = allRows.filter { parseIsoMillis(it.optString("created_at")) >= cutoff }

            val installs = allRows.filter { it.optString("event_name") == "app_install" }.map { it.optString("session_id") }.filter { it.isNotBlank() }.distinct().size
            val sessions = events.map { it.optString("session_id") }.filter { it.isNotBlank() }.distinct().size
            fun count(name: String) = events.count { it.optString("event_name") == name }
            val busSearch = count("bus_route_search") + count("bus_stand_search")
            val detail = count("route_detail_view")
            val appOpen = count("app_open")

            host.removeAllViews()
            val grid = GridLayout(this@MainActivity).apply { columnCount = 2 }
            val kpis = listOf(
                "App installations" to installs.toString(),
                "App sessions" to sessions.toString(),
                "App opens" to appOpen.toString(),
                "Bus searches" to busSearch.toString(),
                "Route details viewed" to detail.toString(),
                "Recorded events" to events.size.toString()
            )
            kpis.forEachIndexed { idx, (label, value) ->
                val c = AdminUi.card(this@MainActivity, paddingDp = 14, borderColor = AdminPalette.BORDER_ALT, radiusDp = 14f)
                addTo(c, AdminUi.label(this@MainActivity, value, 22f, AdminPalette.BRAND_700, bold = true, mono = true, tabular = true), 2)
                addTo(c, AdminUi.label(this@MainActivity, label, 12f, AdminPalette.TEXT_BODY), 0)
                grid.addView(c, GridLayout.LayoutParams().apply {
                    width = 0
                    columnSpec = GridLayout.spec(idx % 2, 1f)
                    rowSpec = GridLayout.spec(idx / 2)
                    setMargins(if (idx % 2 == 0) 0 else dp(5), dp(5), if (idx % 2 == 1) 0 else dp(5), dp(5))
                })
            }
            addTo(host, grid, 14)

            fun addBreakdownCard(title: String, rows: List<Pair<String, String>>, emptyMsg: String) {
                val card = AdminUi.card(this@MainActivity, paddingDp = 14, radiusDp = 16f)
                addTo(card, AdminUi.label(this@MainActivity, title, 14f, AdminPalette.TEXT_PRIMARY, bold = true), 8)
                if (rows.isEmpty()) {
                    card.addView(AdminUi.label(this@MainActivity, emptyMsg, 12.5f, AdminPalette.TEXT_MUTED))
                } else {
                    rows.forEachIndexed { i, (k, v) ->
                        val r = LinearLayout(this@MainActivity).apply {
                            orientation = LinearLayout.HORIZONTAL
                            gravity = Gravity.CENTER_VERTICAL
                            setPadding(0, dp(7), 0, dp(7))
                        }
                        r.addView(AdminUi.label(this@MainActivity, k, 13f, AdminPalette.TEXT_PRIMARY).apply {
                            maxLines = 1; ellipsize = TextUtils.TruncateAt.END
                        }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(8) })
                        r.addView(AdminUi.label(this@MainActivity, v, 12f, AdminPalette.TEXT_SECONDARY, bold = true, mono = true, tabular = true))
                        card.addView(r)
                        if (i < rows.lastIndex) card.addView(AdminUi.hairline(this@MainActivity))
                    }
                }
                addTo(host, card, 12)
            }

            val byEvent = events.groupingBy { it.optString("event_name") }.eachCount().entries.sortedByDescending { it.value }
                .map { it.key.replace('_', ' ').replaceFirstChar { c -> c.uppercase() } to "${it.value} events" }
            addBreakdownCard("Activity by event", byEvent, "No recorded events in this period.")

            val routeCounts = mutableMapOf<String, Int>()
            val standCounts = mutableMapOf<String, Int>()
            for (row in events) {
                if (row.optString("event_name") == "route_detail_view") {
                    val id = row.optJSONObject("properties")?.optString("route_id").orEmpty()
                    if (id.isNotBlank()) routeCounts[id] = (routeCounts[id] ?: 0) + 1
                }
                if (row.optString("event_name") == "bus_stand_search") {
                    val id = row.optJSONObject("properties")?.optString("stand_id").orEmpty()
                    if (id.isNotBlank()) standCounts[id] = (standCounts[id] ?: 0) + 1
                }
            }
            addBreakdownCard(
                "Most viewed routes",
                routeCounts.entries.sortedByDescending { it.value }.take(8).map { it.key to "${it.value} views" },
                "No route-detail events recorded."
            )
            addBreakdownCard(
                "Most searched bus stands",
                standCounts.entries.sortedByDescending { it.value }.take(8).map { it.key to "${it.value} searches" },
                "No bus-stand searches recorded."
            )

            val cov = AdminUi.card(this@MainActivity, paddingDp = 14, radiusDp = 16f)
            val first = allRows.lastOrNull()?.optString("created_at")?.take(10) ?: "—"
            val latest = allRows.firstOrNull()?.optString("created_at")?.take(10) ?: "—"
            addTo(cov, AdminUi.label(this@MainActivity, "Data coverage", 13.5f, AdminPalette.TEXT_PRIMARY, bold = true), 4)
            addTo(cov, AdminUi.label(this@MainActivity, "Available records: ${allRows.size} events · First recorded: $first · Latest: $latest", 12f, AdminPalette.TEXT_BODY, tabular = true), 4)
            cov.addView(AdminUi.label(this@MainActivity, "Ad earnings are not included: Start.io revenue reporting/API has not been connected. Install counts represent recorded app_install IDs and may count reinstalls.", 11.5f, AdminPalette.TEXT_MUTED))
            addTo(host, cov, 0)
        }
    }

    // -------------------------------------------------------------------------
    // History
    // -------------------------------------------------------------------------

    private fun history(reset: Boolean) {
        if (reset) {
            historyItems.clear(); historyHasMore = false; historyState = null
        }
        screen("History", true, "Permanent record of published Place and Route changes.")
        add(AdminUi.secondaryButton(this, "Refresh All", compact = true) { history(true) }, 12)

        val filterCard = AdminUi.card(this, paddingDp = 14, radiusDp = 16f)
        addTo(filterCard, AdminUi.fieldLabel(this, "Action"), 4)
        val op = AdminUi.spinner(this, listOf("All actions", "Add / Update", "Delete"), when (historyFilterOperation) { "upsert" -> 1; "delete" -> 2; else -> 0 })
        addTo(filterCard, op, 10)
        addTo(filterCard, AdminUi.fieldLabel(this, "Record type"), 4)
        val type = AdminUi.spinner(this, listOf("All types", "Route", "Place"), when (historyFilterType) { "route" -> 1; "place" -> 2; else -> 0 })
        addTo(filterCard, type, 10)
        addTo(filterCard, AdminUi.fieldLabel(this, "Source"), 4)
        val src = AdminUi.spinner(this, listOf("All sources", "Web Admin", "Android App", "Legacy"), when (historyFilterSource) { "web_admin" -> 1; "android_app" -> 2; "legacy" -> 3; else -> 0 })
        addTo(filterCard, src, 10)
        addTo(filterCard, AdminUi.fieldLabel(this, "Record ID"), 4)
        val search = AdminUi.input(this, "Search by Route / Place ID", historyFilterSearch)
        addTo(filterCard, search, 10)
        addTo(filterCard, AdminUi.fieldLabel(this, "From date (YYYY-MM-DD)"), 4)
        val from = AdminUi.input(this, "YYYY-MM-DD", historyFilterFrom)
        addTo(filterCard, from, 10)
        addTo(filterCard, AdminUi.fieldLabel(this, "To date (YYYY-MM-DD)"), 4)
        val to = AdminUi.input(this, "YYYY-MM-DD", historyFilterTo)
        addTo(filterCard, to, 12)

        val btnRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        btnRow.addView(AdminUi.primaryButton(this, "Apply Filters", compact = true) {
            historyFilterOperation = listOf("", "upsert", "delete")[op.selectedItemPosition]
            historyFilterType = listOf("", "route", "place")[type.selectedItemPosition]
            historyFilterSource = listOf("", "web_admin", "android_app", "legacy")[src.selectedItemPosition]
            historyFilterSearch = search.text.toString().trim()
            historyFilterFrom = from.text.toString().trim()
            historyFilterTo = to.text.toString().trim()
            historyItems.clear(); historyHasMore = false; historyState = null
            loadHistoryPage(true)
        }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(5) })
        btnRow.addView(AdminUi.dangerButton(this, "Clear Filters", compact = true) {
            historyFilterOperation = ""; historyFilterType = ""; historyFilterSource = ""
            historyFilterSearch = ""; historyFilterFrom = ""; historyFilterTo = ""
            history(true)
        }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(5) })
        filterCard.addView(btnRow)
        add(filterCard, 12)

        historyStatus = AdminUi.label(this, "Loading history…", 12f, AdminPalette.TEXT_MUTED, tabular = true)
        add(historyStatus!!, 10)
        historyList = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        add(historyList!!, 0)
        loadHistoryPage(reset)
    }

    private fun historyIdentity(row: JSONObject): String = listOf(
        row.optString("id").ifBlank { "${row.optString("revision")}|${row.optString("entity_type")}|${row.optString("entity_id")}|${row.optString("operation")}|${row.optString("created_at")}" },
        row.optJSONObject("before")?.toString().orEmpty(),
        row.optJSONObject("payload")?.toString().orEmpty()
    ).joinToString("|")

    private fun historyChanged(row: JSONObject): String {
        if (row.optString("operation") == "delete") return "Moved to Recycle Bin"
        val before = row.optJSONObject("before") ?: return "New or first version in available history"
        val after = row.optJSONObject("payload") ?: JSONObject()
        val keys = (before.keys().asSequence().toList() + after.keys().asSequence().toList()).distinct()
        val changed = keys.filter { (before.opt(it) ?: JSONObject.NULL).toString() != (after.opt(it) ?: JSONObject.NULL).toString() }
        return if (changed.isEmpty()) "Re-published · no field changes detected" else changed.joinToString(", ")
    }

    private fun historyLabel(row: JSONObject): String {
        val p = row.optJSONObject("payload") ?: row.optJSONObject("before") ?: JSONObject()
        if (row.optString("entity_type") == "route") {
            return p.optString("from", "?") + " → " + p.optString("to", "?") + p.optString("time").takeIf { it.isNotBlank() }?.let { " · $it" }.orEmpty()
        }
        val n = p.optJSONObject("name") ?: JSONObject()
        return n.optString("en").ifBlank { n.optString("hi").ifBlank { n.optString("pa").ifBlank { row.optString("entity_id") } } }
    }

    private fun historySource(row: JSONObject): String = when (row.optString("source").lowercase(Locale.ROOT)) {
        "web_admin" -> "Web Admin"
        "android_app" -> "Android App"
        "legacy", "" -> "Legacy / Unknown"
        else -> row.optString("source").replace('_', ' ').replaceFirstChar { it.uppercase() }
    }

    private fun loadHistoryPage(reset: Boolean) {
        if (historyLoading) return
        historyLoading = true
        historyStatus?.text = if (reset) "Loading latest history…" else "Loading older history…"
        lifecycleScope.launch {
            try {
                val req = JSONObject().put("limit", 200)
                if (!reset) {
                    val last = historyItems.lastOrNull()
                    if (last != null && last.optLong("revision") > 0) {
                        req.put("before_revision", last.optLong("revision"))
                        req.put("before_entity_type", last.optString("entity_type"))
                        req.put("before_entity_id", last.optString("entity_id"))
                    }
                }
                if (historyFilterOperation.isNotBlank()) req.put("filter_operation", historyFilterOperation)
                if (historyFilterType.isNotBlank()) req.put("filter_entity_type", historyFilterType)
                if (historyFilterSource.isNotBlank()) req.put("filter_source", historyFilterSource)
                if (historyFilterSearch.isNotBlank()) req.put("filter_search", historyFilterSearch)
                if (historyFilterFrom.isNotBlank()) req.put("filter_from", historyFilterFrom)
                if (historyFilterTo.isNotBlank()) req.put("filter_to", historyFilterTo)
                val result = api.history(req)
                val rows = result.optJSONArray("items") ?: JSONArray()
                val known = historyItems.map { historyIdentity(it) }.toHashSet()
                for (i in 0 until rows.length()) {
                    val row = rows.getJSONObject(i)
                    if (known.add(historyIdentity(row))) historyItems.add(row)
                }
                historyHasMore = result.optBoolean("has_more")
                historyState = result.optJSONObject("state")
                renderHistoryRows()
            } catch (e: Exception) {
                historyStatus?.text = "Could not load history: ${e.message ?: "Request failed"}"
                historyList?.removeAllViews()
                historyList?.addView(AdminUi.primaryButton(this@MainActivity, "Retry") { loadHistoryPage(reset) })
            } finally {
                historyLoading = false
            }
        }
    }

    private fun renderHistoryRows() {
        val list = historyList ?: return
        list.removeAllViews()
        val st = historyState
        historyStatus?.text = if (st != null) {
            "Current revision ${st.optLong("revision")} · Last published ${historyDate(st.optString("published_at"))}"
        } else {
            "${historyItems.size} history records"
        }
        if (historyItems.isEmpty()) {
            list.addView(AdminUi.emptyState(this, "No history records found", "Try adjusting your filters."))
            return
        }
        historyItems.forEach { row ->
            val card = AdminUi.card(this, paddingDp = 14, borderColor = AdminPalette.BORDER_ALT, radiusDp = 16f)
            val top = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
            top.addView(AdminUi.label(this, "Revision #${row.optLong("revision")}", 12.5f, AdminPalette.TEXT_PRIMARY, bold = true, mono = true, tabular = true), LinearLayout.LayoutParams(0, -2, 1f))
            top.addView(AdminUi.label(this, "${historySource(row)} · ${historyDate(row.optString("created_at"))}", 11f, AdminPalette.TEXT_MUTED, tabular = true))
            addTo(card, top, 6)
            addTo(card, AdminUi.label(this, historyLabel(row), 15.5f, AdminPalette.TEXT_PRIMARY, bold = true), 2)
            addTo(card, AdminUi.label(this, "${row.optString("entity_type", "record").replace('_', ' ').uppercase()} · ${row.optString("operation", "unknown").replace('_', ' ').uppercase()}", 11.5f, AdminPalette.BRAND_700, bold = true), 8)
            addTo(card, AdminUi.hairline(this), 8)
            addTo(card, AdminUi.label(this, "Record ID", 10.5f, AdminPalette.TEXT_MUTED, bold = true), 1)
            addTo(card, AdminUi.label(this, row.optString("entity_id").ifBlank { "Not available" }, 12f, AdminPalette.TEXT_PRIMARY, mono = true).apply { setTextIsSelectable(true) }, 6)
            val actor = row.optString("admin_email").ifBlank { row.optString("actor").ifBlank { row.optString("admin_id") } }
            if (actor.isNotBlank()) {
                addTo(card, AdminUi.label(this, "Admin", 10.5f, AdminPalette.TEXT_MUTED, bold = true), 1)
                addTo(card, AdminUi.label(this, actor, 12f, AdminPalette.TEXT_PRIMARY).apply { setTextIsSelectable(true) }, 6)
            }
            addTo(card, AdminUi.label(this, "What changed", 10.5f, AdminPalette.TEXT_MUTED, bold = true), 1)
            card.addView(AdminUi.label(this, historyChanged(row), 12.5f, AdminPalette.TEXT_BODY).apply { setTextIsSelectable(true) })
            addTo(list, card, 10)
        }
        if (historyHasMore) {
            list.addView(AdminUi.primaryButton(this, "Load older history") { loadHistoryPage(false) })
        } else {
            list.addView(AdminUi.label(this, "You’re all caught up · no older records", 12f, AdminPalette.TEXT_MUTED).apply {
                gravity = Gravity.CENTER; setPadding(0, dp(8), 0, dp(12))
            })
        }
    }

    // -------------------------------------------------------------------------
    // Errors & Sync Monitor
    // -------------------------------------------------------------------------

    private fun errors() {
        screen("Errors", true, "Device sync health and failed changes are shown here only. History contains published changes only.")
        val bar = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        val statusSpinner = AdminUi.spinner(
            this,
            listOf("Pending errors", "All errors", "Resolved", "Superseded"),
            when (historyMonitorStatusValue) { "all" -> 1; "resolved" -> 2; "superseded" -> 3; else -> 0 }
        )
        bar.addView(statusSpinner, LinearLayout.LayoutParams(0, dp(44), 1f).apply { marginEnd = dp(8) })
        bar.addView(AdminUi.secondaryButton(this, "Refresh", compact = true) {
            historyMonitorStatusValue = listOf("pending", "all", "resolved", "superseded")[statusSpinner.selectedItemPosition]
            loadHistoryMonitor()
        })
        add(bar, 14)
        historyMonitorList = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        add(historyMonitorList!!, 0)
        loadHistoryMonitor()
    }

    private fun loadHistoryMonitor() {
        if (historyMonitorLoading) return
        historyMonitorLoading = true
        historyMonitorList?.removeAllViews()
        historyMonitorList?.addView(AdminUi.label(this, "Loading device sync information…", 13f, AdminPalette.TEXT_MUTED))
        lifecycleScope.launch {
            try {
                historyMonitorState = api.history(JSONObject().put("action", "sync-monitor").put("status", historyMonitorStatusValue))
                historyMonitorError = ""
            } catch (e: Exception) {
                historyMonitorError = e.message ?: "Request failed"
            } finally {
                historyMonitorLoading = false
                renderHistoryMonitor()
            }
        }
    }

    private fun renderHistoryMonitor() {
        val list = historyMonitorList ?: return
        list.removeAllViews()
        if (historyMonitorError.isNotBlank()) {
            list.addView(AdminUi.noticeBanner(this, "Could not load Sync Monitoring: $historyMonitorError", isError = true))
            return
        }
        val state = historyMonitorState ?: run {
            list.addView(AdminUi.emptyState(this, "No sync monitor data available."))
            return
        }
        val devices = state.optJSONArray("devices") ?: JSONArray()
        val errors = state.optJSONArray("errors") ?: JSONArray()
        val serverRev = state.optJSONObject("state")?.optLong("revision") ?: 0L
        val pending = (0 until errors.length()).count { errors.optJSONObject(it)?.optString("status") == "pending" }
        val failed = (0 until devices.length()).count { !devices.optJSONObject(it)?.optString("last_error").isNullOrBlank() }

        addTo(list, AdminUi.label(this, "Devices: ${devices.length()} · Pending errors: $pending · Devices with errors: $failed · Server revision: $serverRev", 12f, AdminPalette.TEXT_BODY, bold = true, tabular = true), 12)

        addTo(list, AdminUi.label(this, "Devices", 14f, AdminPalette.TEXT_PRIMARY, bold = true), 6)
        if (devices.length() == 0) {
            addTo(list, AdminUi.label(this, "No device sync reports received yet.", 12.5f, AdminPalette.TEXT_MUTED), 10)
        } else {
            for (i in 0 until devices.length()) {
                val d = devices.optJSONObject(i) ?: continue
                val c = AdminUi.card(this, paddingDp = 12, radiusDp = 12f)
                addTo(c, AdminUi.label(this, "Device: ${d.optString("device_id", "—")}", 12.5f, AdminPalette.TEXT_PRIMARY, bold = true, mono = true), 2)
                addTo(c, AdminUi.label(this, "App: ${d.optString("app_version", "—")} · Last sync revision: ${d.optLong("last_success_revision")}", 11.5f, AdminPalette.TEXT_BODY, tabular = true), 2)
                c.addView(AdminUi.label(this, "Last seen: ${historyDate(d.optString("last_seen_at"))} · Error: ${d.optString("last_error").ifBlank { "—" }}", 11.5f, AdminPalette.TEXT_MUTED))
                addTo(list, c, 8)
            }
        }

        val bulk = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        bulk.addView(AdminUi.primaryButton(this, "Clear All Errors", compact = true) {
            if (errors.length() > 0) confirm("Move all errors in this section to the Errors Recycle Bin?") {
                task {
                    api.history(JSONObject().put("action", "sync-error-manage").put("manage_action", "clear-all").put("status", historyMonitorStatusValue))
                    toast("Errors moved to Recycle Bin.")
                    loadHistoryMonitor()
                }
            }
        }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(5) })
        bulk.addView(AdminUi.dangerButton(this, "Delete All Errors", compact = true) {
            if (errors.length() > 0) confirm("Permanently delete all active sync errors and all recycled sync errors? This cannot be undone.") {
                task {
                    api.history(JSONObject().put("action", "sync-error-manage").put("manage_action", "delete-all").put("status", historyMonitorStatusValue))
                    toast("Errors permanently deleted.")
                    loadHistoryMonitor()
                }
            }
        }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(5) })
        addTo(list, bulk, 12)

        addTo(list, AdminUi.label(this, "Failed change records", 14f, AdminPalette.TEXT_PRIMARY, bold = true), 6)
        if (errors.length() == 0) {
            addTo(list, AdminUi.emptyState(this, "No matching sync errors", "All devices are reporting cleanly for this status."), 12)
        } else {
            for (i in 0 until errors.length()) {
                val e = errors.optJSONObject(i) ?: continue
                val device = e.optString("device_id")
                val rev = e.optLong("revision")
                val eType = e.optString("entity_type")
                val eId = e.optString("entity_id")
                val c = AdminUi.card(this, paddingDp = 13, bgColor = AdminPalette.ORANGE_BG, borderColor = AdminPalette.WARN_BORDER, radiusDp = 14f)
                addTo(c, AdminUi.label(this, "${e.optString("status").uppercase()} · Revision $rev", 12f, 0xFF9A3412.toInt(), bold = true, tabular = true), 2)
                addTo(c, AdminUi.label(this, "Device: $device · $eType · $eId", 11.5f, AdminPalette.TEXT_BODY), 2)
                addTo(c, AdminUi.label(this, "${e.optString("error_code")}: ${e.optString("error_message")}", 12f, AdminPalette.TEXT_PRIMARY, bold = true), 2)
                addTo(c, AdminUi.label(this, "Attempts: ${e.optInt("attempts")} · Next retry: ${historyDate(e.optString("next_retry_at"))}", 11f, AdminPalette.TEXT_MUTED, tabular = true), 8)
                val acts = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
                if (e.optString("status") == "pending") {
                    acts.addView(AdminUi.primaryButton(this, "Retry now", compact = true) {
                        task {
                            api.history(JSONObject().put("action", "sync-retry").put("device_id", device).put("revision", rev).put("entity_type", eType).put("entity_id", eId))
                            toast("Retry scheduled.")
                            loadHistoryMonitor()
                        }
                    }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(4) })
                }
                acts.addView(AdminUi.secondaryButton(this, "Clear", compact = true) {
                    confirm("Move this error to the Errors Recycle Bin?") {
                        task {
                            api.history(JSONObject().put("action", "sync-error-manage").put("manage_action", "clear").put("device_id", device).put("revision", rev).put("entity_type", eType).put("entity_id", eId))
                            toast("Error moved to Recycle Bin.")
                            loadHistoryMonitor()
                        }
                    }
                }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(4) })
                acts.addView(AdminUi.dangerButton(this, "Delete", compact = true) {
                    confirm("Permanently delete this error? This cannot be undone.") {
                        task {
                            api.history(JSONObject().put("action", "sync-error-manage").put("manage_action", "delete").put("device_id", device).put("revision", rev).put("entity_type", eType).put("entity_id", eId))
                            toast("Error permanently deleted.")
                            loadHistoryMonitor()
                        }
                    }
                }, LinearLayout.LayoutParams(0, -2, 1f))
                c.addView(acts)
                addTo(list, c, 8)
            }
        }

        val bin = state.optJSONArray("recycle") ?: JSONArray()
        val binCard = AdminUi.card(this, paddingDp = 12, radiusDp = 12f)
        val binRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        binRow.addView(AdminUi.label(this, "Errors Recycle Bin · ${bin.length()}", 12.5f, AdminPalette.TEXT_BODY, bold = true, tabular = true), LinearLayout.LayoutParams(0, -2, 1f))
        if (bin.length() > 0) {
            binRow.addView(AdminUi.secondaryButton(this, "Open Bin", compact = true) { recycle() })
        }
        binCard.addView(binRow)
        list.addView(binCard)
    }

    // -------------------------------------------------------------------------
    // Recycle Bin
    // -------------------------------------------------------------------------

    private fun recycle() {
        screen("Recycle Bin", true, "Restore deleted routes, bus stops, and sync errors, or remove recovery copies permanently.")
        add(AdminUi.secondaryButton(this, "Refresh", compact = true) { recycle() }, 12)
        task {
            val a = api.publish(JSONObject().put("action", "recycle-list")).optJSONArray("items") ?: JSONArray()
            val monitor = api.history(JSONObject().put("action", "sync-monitor").put("status", "all"))
            val errorBin = monitor.optJSONArray("recycle") ?: JSONArray()
            if (a.length() == 0 && errorBin.length() == 0) {
                add(AdminUi.emptyState(this@MainActivity, "Recycle Bin is empty", "Deleted routes, stops, and errors appear here."))
                return@task
            }
            add(AdminUi.label(this@MainActivity, "Routes & Bus Stops", 14f, AdminPalette.TEXT_BODY, bold = true), 8)
            if (a.length() == 0) {
                add(AdminUi.label(this@MainActivity, "No route or bus-stop items in this section.", 13f, AdminPalette.TEXT_MUTED), 12)
            } else {
                val placeMap = dao.allPlaces().associateBy { it.id }
                for (i in 0 until a.length()) {
                    val x = a.getJSONObject(i)
                    val id = x.optLong("id")
                    val type = x.optString("entity_type")
                    val entity = x.optString("entity_id")
                    val deleted = x.optString("deleted_at").replace('T', ' ').take(16)
                    val payload = x.optJSONObject("payload") ?: JSONObject()
                    val label = when (type) {
                        "route" -> (placeMap[payload.optString("from")]?.let { placeName(it) } ?: payload.optString("from")) +
                            " → " + (placeMap[payload.optString("to")]?.let { placeName(it) } ?: payload.optString("to"))
                        "place" -> payload.optJSONObject("name")?.optString("en").orEmpty().ifBlank { entity }
                        else -> entity
                    }
                    val card = AdminUi.card(this@MainActivity, paddingDp = 14, radiusDp = 16f)
                    addTo(card, AdminUi.label(this@MainActivity, label.ifBlank { entity }, 15.5f, AdminPalette.TEXT_PRIMARY, bold = true), 2)
                    addTo(card, AdminUi.label(this@MainActivity, "${type.uppercase()} · ID: $entity · Deleted: $deleted", 11.5f, AdminPalette.TEXT_MUTED, tabular = true), 10)
                    val acts = LinearLayout(this@MainActivity).apply { orientation = LinearLayout.HORIZONTAL }
                    acts.addView(AdminUi.primaryButton(this@MainActivity, "Restore", compact = true) {
                        task {
                            val r = restoreRecycleItem(id)
                            toast("Restored · revision ${r.optLong("revision")}")
                            prepareData()
                            recycle()
                        }
                    }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(5) })
                    acts.addView(AdminUi.dangerButton(this@MainActivity, "Permanent Delete", compact = true) {
                        confirm("Permanently delete this item? Its recovery copy will be removed permanently and this cannot be undone.") {
                            task {
                                api.publish(JSONObject().put("action", "recycle-purge").put("id", id))
                                toast("Permanently deleted")
                                recycle()
                            }
                        }
                    }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(5) })
                    card.addView(acts)
                    add(card, 10)
                }
            }

            add(AdminUi.label(this@MainActivity, "Sync Errors", 14f, AdminPalette.TEXT_BODY, bold = true).apply { setPadding(0, dp(8), 0, 0) }, 8)
            if (errorBin.length() == 0) {
                add(AdminUi.label(this@MainActivity, "No recycled sync errors.", 13f, AdminPalette.TEXT_MUTED), 0)
            } else {
                for (i in 0 until errorBin.length()) {
                    val item = errorBin.optJSONObject(i) ?: continue
                    val binId = item.optLong("id")
                    val snap = item.optJSONObject("snapshot") ?: JSONObject()
                    val card = AdminUi.card(this@MainActivity, paddingDp = 14, radiusDp = 16f)
                    addTo(card, AdminUi.label(this@MainActivity, "${snap.optString("error_code")} · ${snap.optString("entity_type")} · ${snap.optString("entity_id")}", 14f, AdminPalette.TEXT_PRIMARY, bold = true), 2)
                    addTo(card, AdminUi.label(this@MainActivity, "Status: ${snap.optString("status")} · Revision: ${snap.optLong("revision")} · Moved: ${historyDate(item.optString("archived_at"))}", 11.5f, AdminPalette.TEXT_MUTED, tabular = true), 4)
                    addTo(card, AdminUi.label(this@MainActivity, snap.optString("error_message"), 12f, AdminPalette.TEXT_BODY), 10)
                    val acts = LinearLayout(this@MainActivity).apply { orientation = LinearLayout.HORIZONTAL }
                    acts.addView(AdminUi.primaryButton(this@MainActivity, "Restore", compact = true) {
                        confirm("Restore this error to the active error list?") {
                            task {
                                api.history(JSONObject().put("action", "sync-error-manage").put("manage_action", "restore").put("bin_id", binId))
                                toast("Error restored.")
                                recycle()
                            }
                        }
                    }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(5) })
                    acts.addView(AdminUi.dangerButton(this@MainActivity, "Permanent Delete", compact = true) {
                        confirm("Permanently delete this recycled error? This cannot be undone.") {
                            task {
                                api.history(JSONObject().put("action", "sync-error-manage").put("manage_action", "purge").put("bin_id", binId))
                                toast("Recycled error permanently deleted.")
                                recycle()
                            }
                        }
                    }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(5) })
                    card.addView(acts)
                    add(card, 10)
                }
            }
        }
    }

    // -------------------------------------------------------------------------
    // Bus Directory & Form
    // -------------------------------------------------------------------------

    private fun busDirectory() {
        screen(tr("Bus Directory", "बस डायरेक्टरी", "ਬੱਸ ਡਾਇਰੈਕਟਰੀ"), true, tr("Manage published bus operators and add new bus services", "बस ऑपरेटर देखें, जोड़ें और अपडेट करें", "ਬੱਸ ਆਪਰੇਟਰ ਵੇਖੋ, ਜੋੜੋ ਅਤੇ ਅੱਪਡੇਟ ਕਰੋ"))
        val topRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        topRow.addView(AdminUi.secondaryButton(this, tr("Refresh", "रिफ्रेश", "ਰੀਫ੍ਰੈਸ਼"), compact = true) { busDirectory() }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(5) })
        topRow.addView(AdminUi.primaryButton(this, "+  Add Bus", compact = true) { busOperatorForm(null) }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginStart = dp(5) })
        add(topRow, 12)
        task {
            val rows = api.busOperators()
            add(AdminUi.label(this@MainActivity, "${rows.length()} operator listings", 12f, AdminPalette.TEXT_MUTED, bold = true, tabular = true), 10)
            if (rows.length() == 0) {
                add(AdminUi.emptyState(this@MainActivity, "No bus operators found in the directory.", "Add your first bus operator listing."))
                return@task
            }
            for (i in 0 until rows.length()) {
                val x = rows.optJSONObject(i) ?: continue
                val id = x.optString("id")
                val name = x.optString("service_name").ifBlank { x.optString("operator_name") }.ifBlank { "Bus service" }
                val types = x.optJSONArray("bus_types")?.let { a -> (0 until a.length()).joinToString(", ") { a.optString(it) } } ?: x.optString("bus_type")
                val active = x.optBoolean("active", true)

                val card = AdminUi.card(this@MainActivity, paddingDp = 15, radiusDp = 16f)
                val head = LinearLayout(this@MainActivity).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
                head.addView(AdminUi.label(this@MainActivity, name, 15.5f, AdminPalette.TEXT_PRIMARY, bold = true), LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(8) })
                head.addView(AdminUi.label(this@MainActivity, if (active) "Active listing" else "Hidden listing", 11.5f, if (active) AdminPalette.STOP_START else AdminPalette.TILE_HISTORY, bold = true))
                addTo(card, head, 6)
                if (x.optString("location").isNotBlank()) addTo(card, AdminUi.label(this@MainActivity, "Operating location: ${x.optString("location")}", 12.5f, AdminPalette.TEXT_BODY), 2)
                if (types.isNotBlank()) addTo(card, AdminUi.label(this@MainActivity, "Bus types: $types", 12.5f, AdminPalette.TEXT_BODY), 2)
                if (x.optString("phone").isNotBlank()) addTo(card, AdminUi.label(this@MainActivity, "Booking phone: ${x.optString("phone")}", 12.5f, AdminPalette.TEXT_BODY, tabular = true), 2)
                if (x.optString("whatsapp").isNotBlank()) addTo(card, AdminUi.label(this@MainActivity, "WhatsApp: ${x.optString("whatsapp")}", 12.5f, AdminPalette.TEXT_BODY, tabular = true), 2)
                if (x.optString("details").isNotBlank()) addTo(card, AdminUi.label(this@MainActivity, "Extra message: ${x.optString("details")}", 12f, AdminPalette.TEXT_MUTED), 4)

                val actions = LinearLayout(this@MainActivity).apply { orientation = LinearLayout.HORIZONTAL }
                actions.addView(AdminUi.primaryButton(this@MainActivity, "Edit", compact = true) { busOperatorForm(x) }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(4) })
                actions.addView(AdminUi.secondaryButton(this@MainActivity, if (active) "Hide" else "Publish", compact = true) {
                    task {
                        api.setBusOperatorActive(id, !active)
                        toast(if (active) "Operator hidden." else "Operator published.")
                        busDirectory()
                    }
                }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(4) })
                actions.addView(AdminUi.dangerButton(this@MainActivity, "Delete", compact = true) {
                    confirm("Delete this bus operator?") {
                        task {
                            api.deleteBusOperator(id)
                            toast("Operator deleted.")
                            busDirectory()
                        }
                    }
                }, LinearLayout.LayoutParams(0, -2, 1f))
                card.addView(actions, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8) })
                add(card, 10)
            }
        }
    }

    private fun busOperatorForm(existing: JSONObject?) {
        val editing = existing != null
        val known = listOf("Ordinary", "Seater", "Sleeper", "AC Bus", "Non-AC Bus", "Luxury Bus", "Volvo Bus", "Mini Bus")
        val saved = existing?.optJSONArray("bus_types") ?: JSONArray()
        val savedTypes = (0 until saved.length()).map { saved.optString(it) }
        val customTypes = savedTypes.filter { it !in known && it != "Other" }
        val otherSelected = savedTypes.contains("Other") || customTypes.isNotEmpty()

        screen(if (editing) "Edit Bus Operator" else "Add Bus", true, "Enter the bus service details. Required fields are marked *.") { busDirectory() }
        val card = AdminUi.card(this, paddingDp = 16, radiusDp = 16f)
        addTo(card, AdminUi.fieldLabel(this, "Bus service / company name *"), 4)
        val name = AdminUi.input(this, "Enter service or company name", existing?.optString("service_name").orEmpty().ifBlank { existing?.optString("operator_name").orEmpty() })
        addTo(card, name, 12)
        addTo(card, AdminUi.fieldLabel(this, "Operating location / service area *"), 4)
        val location = AdminUi.input(this, "Enter operating area", existing?.optString("location").orEmpty())
        addTo(card, location, 12)
        addTo(card, AdminUi.fieldLabel(this, "Bus types *"), 4)
        val checks = linkedMapOf<String, CheckBox>()
        (known + listOf("Other")).forEach { type ->
            val cb = CheckBox(this).apply {
                text = type; textSize = 13.5f; setTextColor(AdminPalette.TEXT_PRIMARY)
                isChecked = if (type == "Other") otherSelected else savedTypes.contains(type)
            }
            checks[type] = cb
            addTo(card, cb, 2)
        }
        val otherLabel = AdminUi.fieldLabel(this, "Other bus type (comma separated)").apply { visibility = if (otherSelected) View.VISIBLE else View.GONE }
        val other = AdminUi.input(this, "e.g. Double Decker, Electric", customTypes.joinToString(", ")).apply { visibility = if (otherSelected) View.VISIBLE else View.GONE }
        addTo(card, otherLabel, 4); addTo(card, other, 12)
        checks["Other"]?.setOnCheckedChangeListener { _, checked ->
            otherLabel.visibility = if (checked) View.VISIBLE else View.GONE
            other.visibility = if (checked) View.VISIBLE else View.GONE
        }
        addTo(card, AdminUi.fieldLabel(this, "Booking phone *"), 4)
        val phone = AdminUi.input(this, "10–13 digit phone number", existing?.optString("phone").orEmpty()).apply { inputType = InputType.TYPE_CLASS_PHONE }
        addTo(card, phone, 12)
        addTo(card, AdminUi.fieldLabel(this, "WhatsApp number (optional)"), 4)
        val whatsapp = AdminUi.input(this, "WhatsApp number", existing?.optString("whatsapp").orEmpty()).apply { inputType = InputType.TYPE_CLASS_PHONE }
        addTo(card, whatsapp, 12)
        addTo(card, AdminUi.fieldLabel(this, "Extra message (optional)"), 4)
        val details = AdminUi.input(this, "Additional information", existing?.optString("details").orEmpty(), multiline = true)
        addTo(card, details, 16)

        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        row.addView(AdminUi.primaryButton(this, if (editing) "Save Changes" else "Add Bus") {
            val service = name.text.toString().trim()
            val area = location.text.toString().trim()
            val digits = phone.text.toString().filter { it.isDigit() }
            if (service.isBlank() || area.isBlank() || digits.length !in 10..13) {
                toast("Enter service name, operating location and a valid 10–13 digit phone.")
                return@primaryButton
            }
            val selected = checks.filter { it.key != "Other" && it.value.isChecked }.keys.toMutableList()
            if (checks["Other"]?.isChecked == true) {
                val custom = other.text.toString().split(",").map { it.trim() }.filter { it.isNotBlank() }
                if (custom.isEmpty()) { toast("Enter the custom bus type selected under Other."); return@primaryButton }
                selected.addAll(custom)
            }
            if (selected.isEmpty()) { toast("Select at least one bus type."); return@primaryButton }
            val payload = JSONObject()
                .put("operator_name", service).put("service_name", service)
                .put("bus_types", JSONArray(selected.distinct()))
                .put("location", area).put("phone", phone.text.toString().trim())
                .put("whatsapp", whatsapp.text.toString().trim().takeIf { it.isNotBlank() } ?: JSONObject.NULL)
                .put("details", details.text.toString().trim().takeIf { it.isNotBlank() } ?: JSONObject.NULL)
                .put("active", true)
            task {
                if (editing) api.updateBusOperator(existing!!.optString("id"), payload) else api.createBusOperator(payload)
                toast(if (editing) "Operator changes saved." else "Bus operator added and published.")
                busDirectory()
            }
        }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(5) })
        row.addView(AdminUi.dangerButton(this, "Cancel") { busDirectory() }, LinearLayout.LayoutParams(-2, -2).apply { marginStart = dp(5) })
        card.addView(row)
        add(card, 0)
    }

    private fun approveBusRequest(x: JSONObject) {
        task {
            val service = x.optString("service_name").ifBlank { x.optString("operator_name") }.trim()
            val location = x.optString("location").trim()
            val phone = x.optString("phone").trim()
            val types = x.optJSONArray("bus_types") ?: JSONArray().apply {
                x.optString("bus_type").split(",").map { it.trim() }.filter { it.isNotBlank() }.forEach { put(it) }
            }
            if (service.isBlank() || location.isBlank() || phone.isBlank() || types.length() == 0) {
                throw IllegalStateException("Service name, bus types, operating location and phone are required.")
            }
            val payload = JSONObject()
                .put("operator_name", service).put("service_name", service)
                .put("bus_types", types).put("location", location).put("phone", phone)
                .put("whatsapp", x.optString("whatsapp").takeIf { it.isNotBlank() } ?: JSONObject.NULL)
                .put("details", x.optString("details").takeIf { it.isNotBlank() } ?: JSONObject.NULL)
                .put("active", true)
            val added = api.addBusOperatorIfMissing(payload)
            api.publish(JSONObject().put("action", "review-status").put("table", "bus_operator_submissions").put("id", x.optString("id")).put("status", "approved"))
            toast(if (added) "Approved and added to Bus Directory." else "Already in Bus Directory; request approved.")
            reviews()
        }
    }

    // -------------------------------------------------------------------------
    // Review Center
    // -------------------------------------------------------------------------

    private fun reviews() {
        screen("Review Center", true, "Route requests, corrections, bus operator requests, and user feedback.")
        add(AdminUi.secondaryButton(this, "Refresh", compact = true) { reviews() }, 12)
        task {
            val j = api.publish(JSONObject().put("action", "review-list"))
            val failed = j.optJSONArray("failed") ?: JSONArray()
            if (failed.length() > 0) {
                add(AdminUi.noticeBanner(this@MainActivity, "Warning: some queues could not load: ${(0 until failed.length()).joinToString { failed.optString(it) }}", isWarning = true), 12)
            }
            val tables = listOf("route_submissions", "correction_submissions", "bus_operator_submissions", "feedback_submissions")
            val rows = mutableListOf<Pair<String, JSONObject>>()
            tables.forEach { t ->
                val a = j.optJSONArray(t) ?: JSONArray()
                for (i in 0 until a.length()) rows.add(t to a.getJSONObject(i))
            }
            val statuses = listOf("pending" to "Pending", "reviewed" to "Seen / Reviewed", "approved" to "Approved", "rejected" to "Rejected", "deleted" to "Deleted")
            val bar = LinearLayout(this@MainActivity).apply { orientation = LinearLayout.HORIZONTAL }
            statuses.forEach { (st, label) ->
                val count = rows.count { it.second.optString("status", "pending") == st }
                bar.addView(
                    AdminUi.filterChip(this@MainActivity, "$label ($count)", reviewFilter == st) {
                        reviewFilter = st
                        reviews()
                    },
                    LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(6) }
                )
            }
            add(HorizontalScrollView(this@MainActivity).apply {
                isHorizontalScrollBarEnabled = false
                addView(bar)
            }, 14)

            val visible = rows.filter { it.second.optString("status", "pending") == reviewFilter }
            if (visible.isEmpty()) {
                add(AdminUi.emptyState(this@MainActivity, "No requests in this section", "Switch status tabs or tap Refresh to check for new submissions."))
                return@task
            }
            visible.forEach { (table, x) ->
                val id = x.optString("id")
                val feedback = table == "feedback_submissions"
                val isRouteOrCorr = table == "route_submissions" || table == "correction_submissions"
                val isBus = table == "bus_operator_submissions"
                val heading = when (table) {
                    "route_submissions" -> "${x.optString("from_text", "Route")} → ${x.optString("to_text")}"
                    "correction_submissions" -> "Route correction · ${x.optString("route_id")}"
                    "bus_operator_submissions" -> x.optString("operator_name", x.optString("service_name", "Bus request"))
                    else -> x.optString("category", "Feedback")
                }
                val details = when (table) {
                    "route_submissions" -> listOf(
                        "From: " + x.optString("from_text").ifBlank { x.optString("from_id") },
                        "To: " + x.optString("to_text").ifBlank { x.optString("to_id") },
                        "Start: " + x.optString("start_time"),
                        "Service: " + x.optString("service_name"),
                        "Stops: " + (x.optJSONArray("stops")?.let { a ->
                            (0 until a.length()).mapNotNull { i ->
                                val s = a.optJSONObject(i)
                                if (s != null) s.optString("name").ifBlank { s.optString("place_name") }.ifBlank { s.optString("place") } else a.optString(i)
                            }.joinToString(" → ")
                        } ?: ""),
                        "Phone: " + x.optString("phone"),
                        "Request: " + x.optString("submission_type")
                    )
                    "correction_submissions" -> listOf(
                        "Type: " + x.optString("request_type"),
                        "Route ID: " + x.optString("route_id"),
                        "Stop: " + x.optString("stop_id"),
                        "Missing place: " + x.optString("missing_place_name"),
                        "Missing time: " + x.optString("missing_time"),
                        "Corrected time: " + x.optString("corrected_time"),
                        "Notes: " + x.optString("notes"),
                        "Phone: " + x.optString("phone")
                    )
                    "bus_operator_submissions" -> listOf(
                        "Operator: " + x.optString("operator_name"),
                        "Service: " + x.optString("service_name"),
                        "Bus type: " + x.optString("bus_type"),
                        "Seat type: " + x.optString("seat_type"),
                        "Location: " + x.optString("location"),
                        "Route: " + x.optString("from_text") + " → " + x.optString("to_text"),
                        "Phone: " + x.optString("phone"),
                        "WhatsApp: " + x.optString("whatsapp"),
                        "Details: " + x.optString("details")
                    )
                    else -> listOf(
                        "Category: " + x.optString("category"),
                        "Message: " + x.optString("message"),
                        "Related route: " + x.optString("related_route"),
                        "Contact: " + x.optString("contact")
                    )
                }.filter { it.substringAfter(":").trim().let { v -> v.isNotBlank() && v != "→" } }.joinToString("\n")

                val card = AdminUi.card(this@MainActivity, paddingDp = 15, radiusDp = 16f)
                addTo(card, AdminUi.label(this@MainActivity, heading, 15.5f, AdminPalette.TEXT_PRIMARY, bold = true), 2)
                addTo(card, AdminUi.label(this@MainActivity, "${x.optString("created_at").replace('T', ' ').take(16)} · ${table.replace('_', ' ')}", 11f, AdminPalette.TEXT_MUTED, tabular = true), 8)
                if (details.isNotBlank()) addTo(card, AdminUi.label(this@MainActivity, details, 12.5f, AdminPalette.TEXT_BODY), 10)

                if (feedback) {
                    addTo(card, AdminUi.label(this@MainActivity, "Read-only feedback", 11.5f, AdminPalette.TEXT_MUTED, bold = true), 6)
                    card.addView(AdminUi.primaryButton(this@MainActivity, if (reviewFilter == "reviewed") "Mark Unseen" else "Mark Seen", compact = true) {
                        setStatus(table, id, if (reviewFilter == "reviewed") "pending" else "reviewed")
                    })
                } else {
                    addTo(card, AdminUi.secondaryButton(this@MainActivity, if (isBus) "Review / Edit Bus Request" else "Review / Edit Route", compact = true) {
                        if (isBus) editReview(table, x) else editReviewRoute(table, x)
                    }, 8)

                    val row1 = LinearLayout(this@MainActivity).apply { orientation = LinearLayout.HORIZONTAL }
                    if (reviewFilter == "pending" || reviewFilter == "reviewed") {
                        row1.addView(AdminUi.primaryButton(this@MainActivity, if (isRouteOrCorr) "Review & Publish" else "Approve", compact = true) {
                            when {
                                isRouteOrCorr -> editReviewRoute(table, x)
                                isBus -> approveBusRequest(x)
                                else -> setStatus(table, id, "approved")
                            }
                        }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(4) })
                    }
                    if (reviewFilter == "approved" && isBus) {
                        row1.addView(AdminUi.primaryButton(this@MainActivity, "Add to Directory", compact = true) { approveBusRequest(x) }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(4) })
                    }
                    if (reviewFilter != "rejected" && reviewFilter != "deleted") {
                        row1.addView(AdminUi.dangerButton(this@MainActivity, "Reject", compact = true) { setStatus(table, id, "rejected") }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(4) })
                    }
                    if (row1.childCount > 0) addTo(card, row1, 6)

                    val row2 = LinearLayout(this@MainActivity).apply { orientation = LinearLayout.HORIZONTAL }
                    if (reviewFilter == "deleted") {
                        row2.addView(AdminUi.primaryButton(this@MainActivity, "Restore", compact = true) { setStatus(table, id, "pending") }, LinearLayout.LayoutParams(0, -2, 1f))
                    } else {
                        if (reviewFilter != "pending") {
                            row2.addView(AdminUi.secondaryButton(this@MainActivity, "Move to Pending", compact = true) { setStatus(table, id, "pending") }, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(4) })
                        }
                        row2.addView(AdminUi.dangerButton(this@MainActivity, "Delete", compact = true) {
                            confirm("Move request to Deleted?") { setStatus(table, id, "deleted") }
                        }, LinearLayout.LayoutParams(0, -2, 1f))
                    }
                    card.addView(row2)
                }
                add(card, 10)
            }
        }
    }

    private fun setStatus(table: String, id: String, status: String) {
        task {
            api.publish(JSONObject().put("action", "review-status").put("table", table).put("id", id).put("status", status))
            toast("Request updated to $status.")
            reviews()
        }
    }

    private fun editReview(table: String, x: JSONObject) {
        val keys = when (table) {
            "route_submissions" -> listOf("from_text", "to_text", "start_time", "service_name", "phone", "route_text")
            "correction_submissions" -> listOf("request_type", "route_id", "stop_id", "before_stop_id", "after_stop_id", "missing_place_name", "missing_time", "corrected_time", "notes", "phone", "change_summary")
            else -> listOf("operator_name", "service_name", "bus_type", "bus_types", "seat_type", "sleeper_count", "seater_count", "from_text", "to_text", "location", "phone", "whatsapp", "details")
        }
        screen("Review / Edit Bus Request", true, "Update the submitted information, then save it to the shared review queue.") { reviews() }
        val card = AdminUi.card(this, paddingDp = 16, radiusDp = 16f)
        val inputs = keys.associateWith { key ->
            val value = if (key == "bus_types") {
                x.optJSONArray("bus_types")?.let { a -> (0 until a.length()).joinToString(", ") { a.optString(it) } } ?: x.optString("bus_type")
            } else {
                x.optString(key)
            }
            addTo(card, AdminUi.fieldLabel(this, key.replace('_', ' ').replaceFirstChar { it.uppercase() }), 4)
            val edit = AdminUi.input(this, "", value, multiline = key == "details" || key == "notes")
            addTo(card, edit, 10)
            edit
        }
        addTo(card, AdminUi.primaryButton(this, "Save Request") {
            task {
                if (table == "bus_operator_submissions" && (inputs["operator_name"]?.text.isNullOrBlank() || inputs["phone"]?.text.isNullOrBlank())) {
                    throw IllegalStateException("Operator name and mobile are required")
                }
                val fields = JSONObject()
                inputs.forEach { (k, v) ->
                    val txt = v.text.toString().trim()
                    if (txt.isNotBlank()) {
                        if (k == "bus_types") fields.put(k, JSONArray(txt.split(",").map { it.trim() }.filter { it.isNotBlank() }.distinct()))
                        else fields.put(k, txt)
                    }
                }
                api.publish(JSONObject().put("action", "review-edit").put("table", table).put("id", x.optString("id")).put("fields", fields))
                toast("Request saved")
                reviews()
            }
        }, 0)
        add(card, 0)
    }
}
