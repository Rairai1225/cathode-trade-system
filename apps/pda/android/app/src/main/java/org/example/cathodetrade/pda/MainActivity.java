package org.example.cathodetrade.pda;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.RectF;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;

public class MainActivity extends FieldLanguageActivity {
    private static final String PREFS_NAME = "pda_prototype_prefs";
    private static final String KEY_SERVER_BASE = "server_base";
    private static final String KEY_TOKEN = "token";
    private static final String KEY_TOKEN_TYPE = "token_type";
    private static final String KEY_EXPIRES_AT = "expires_at";
    private static final String KEY_USER_NAME = "user_name";
    private static final String KEY_USER_EMAIL = "user_email";
    private static final String KEY_LOGIN_TIME = "login_time";
    private static final String KEY_CAN_REGISTER = "can_register";
    private static final String KEY_CAN_PRINT = "can_print";
    private static final String LOOKUP_ONLY = "当前账号只可查询标签。";
    private static final String REGISTER_ALLOWED = "当前账号可以保存扫码记录、提交作业申请。";
    private static final String KEY_ACTION_CODE = "action_code";
    private static final String KEY_LOGIN_SERVER = "login_server";
    private static final String KEY_RECEIPT_BUCKET = "account_receipt_bucket";
    private static final String KEY_LAST_K319_DEVICE_ADDRESS = "last_k319_device_address";

    private static final int REQUEST_TIMEOUT_MS = 8000;
    private static final int MIN_QR_LENGTH = 6;
    private static final int DUPLICATE_SCAN_WINDOW_MS = 3000;
    private static final int MAX_QUERY_CANDIDATES = 12;
    private static final int MAX_DISPLAY_ITEMS = 8;
    private static final int DISPLAY_TEXT_LIMIT = 96;
    private static final int RECENT_SUBMISSION_LIMIT = 10;
    private static final int K319_CONNECT_TIMEOUT_MS = 8000;
    private static final int LABEL_WIDTH_MM = 76;
    private static final int LABEL_HEIGHT_MM = 130;
    private static final int DOTS_PER_MM = 8;
    private static final int LABEL_WIDTH_DOTS = LABEL_WIDTH_MM * DOTS_PER_MM;
    private static final int LABEL_HEIGHT_DOTS = LABEL_HEIGHT_MM * DOTS_PER_MM;
    private static final int BUSINESS_LABEL_BITMAP_WIDTH_DOTS = LABEL_HEIGHT_DOTS;
    private static final int BUSINESS_LABEL_BITMAP_HEIGHT_DOTS = LABEL_WIDTH_DOTS;
    private static final int K319_BITMAP_EG_SLICE_HEIGHT = 64;
    private static final int K319_BITMAP_WRITE_CHUNK_SIZE = 4096;
    private static final long K319_BITMAP_WRITE_DELAY_MS = 20L;
    private static final char[] HEX_DIGITS = "0123456789ABCDEF".toCharArray();
    private static final String K319_TEST_QR_VALUE = "TEST-K319-76X130";
    private static final String K319_TEST_BARCODE_VALUE = "TEST76130";
    private static final int COLOR_TEXT_SECONDARY = Color.rgb(82, 104, 120);
    private static final int COLOR_SUCCESS = Color.rgb(23, 107, 58);
    private static final int COLOR_DANGER = Color.rgb(161, 38, 34);
    private static final String PDA_SOURCE_MODULE = "pda";
    private static final String PDA_BUSINESS_NODE = "PDA 原生扫码";
    private static final String PDA_LOCATION = "PDA 现场";
    private static final String PDA_DEVICE_CODE = "pda-local";
    private static final String PDA_DEVICE_NAME = "Android 演示手持终端";
    private static final String PDA_APP_VERSION = "pda-v0.1";
    private static final String PDA_SCAN_SOURCE = "pda-native-keyboard";
    private static final String LABEL_PRINT_RECORD_BASE_PATH = "/api/v1/label-print-records";
    private static final String FORMAL_PRINT_MODE_PDA = "PDA";
    private static final String FORMAL_PRINT_PRINTER_TYPE_K319 = "K319";
    private static final String FORMAL_PRINT_TEMPLATE_CODE = "K319_HORIZONTAL_MATERIAL_LABEL";
    private static final String FORMAL_PRINT_TEMPLATE_VERSION = "v1.0.0";
    private static final String FORMAL_PRINT_MATERIAL_OBJECT_TYPE_CODE = "YL";
    private static final String RECORD_TYPE_SCAN_EVENT = "scan_event";
    private static final String RECORD_TYPE_WORK_REQUEST = "work_request";
    private static final String WORK_UNIT_OTHER_LABEL = "其他";
    private static final String WORK_LOCATION_OTHER_LABEL = "其他 / 手动输入";
    private static final String[] ACTION_CODES = {
        "query",
        "inbound",
        "outsource_issue",
        "outsource_return",
        "production_issue",
        "production_output",
        "export_outbound"
    };
    private static final String[] ACTION_SCENE_LABELS = {
        "扫码查询",
        "原料入库扫码",
        "外发出库扫码",
        "返还入库扫码",
        "生产领用扫码",
        "生产产出扫码",
        "出口出库扫码"
    };
    private static final String[] WORK_REQUEST_PRIORITY_VALUES = {
        "normal",
        "high",
        "urgent"
    };
    private static final String[] WORK_REQUEST_PRIORITY_LABELS = {
        "普通",
        "加急",
        "异常"
    };
    private static final String[] WORK_REQUEST_UNIT_LABELS = {
        "kg",
        "吨",
        "件",
        "托",
        "袋",
        "箱",
        WORK_UNIT_OTHER_LABEL
    };
    private static final String[] ACTION_SCENE_DESCRIPTIONS = {
        "只查询二维码台账，不涉及库存。",
        "扫描收到的原料，核对标签。",
        "扫描发往外协工厂的原料，核对标签。",
        "扫描外协工厂送回的前驱体，核对标签。",
        "扫描车间领用的物料，核对标签。",
        "扫描本次生产的产品，核对标签。",
        "扫描准备出口的产品，核对标签。"
    };

    private SharedPreferences prefs;
    private ScrollView homePage;
    private ScrollView scanPage;
    private ScrollView recentPage;
    private ScrollView settingsPage;
    private ScrollView k319DeviceTestPage;
    private EditText serverAddressInput;
    private EditText emailInput;
    private EditText passwordInput;
    private TextView topServerStatusText;
    private TextView topLoginStatusText;
    private TextView topTokenStatusText;
    private TextView connectionStatusText;
    private TextView loginStatusText;
    private TextView homeStatusText;
    private Spinner actionSpinner;
    private EditText scanInput;
    private TextView scenarioTitleText;
    private TextView scenarioDescriptionText;
    private TextView actionHintText;
    private TextView lastScanText;
    private TextView scanStatusText;
    private TextView qrDetailText;
    private TextView submitStatusText;
    private TextView recentSubmissionsText;
    private LinearLayout recentRecordRows;
    private TextView qrBoundaryText;
    private HorizontalLabelQrPreviewView horizontalLabelQrPreviewView;
    private TextView horizontalLabelQrShortCodeText;
    private TextView horizontalLabelLogoText;
    private TextView horizontalLabelTitleText;
    private TextView horizontalLabelCodeText;
    private TextView horizontalLabelObjectTypeText;
    private TextView horizontalLabelNameText;
    private TextView horizontalLabelBatchText;
    private TextView horizontalLabelWeightText;
    private TextView horizontalLabelManualText;
    private TextView horizontalLabelLocationText;
    private TextView horizontalLabelSourceText;
    private TextView horizontalLabelTimeText;
    private TextView horizontalLabelBoundaryText;
    private TextView horizontalLabelPreviewNoteText;
    private ImageView horizontalLabelBitmapPreviewImage;
    private FrameLayout fullScreenLabelPreviewOverlay;
    private Dialog labelPreviewDialog;
    private FrameLayout fullScreenLabelPreviewViewport;
    private LinearLayout fullScreenLabelPreviewSurface;
    private ImageView fullScreenLabelBitmapPreviewImage;
    private HorizontalLabelQrPreviewView fullScreenLabelQrPreviewView;
    private TextView fullScreenLabelQrShortCodeText;
    private TextView fullScreenLabelLogoText;
    private TextView fullScreenLabelTitleText;
    private TextView fullScreenLabelCodeText;
    private TextView fullScreenLabelObjectTypeText;
    private TextView fullScreenLabelNameText;
    private TextView fullScreenLabelBatchText;
    private TextView fullScreenLabelWeightText;
    private TextView fullScreenLabelManualText;
    private TextView fullScreenLabelLocationText;
    private TextView fullScreenLabelBoundaryText;
    private TextView businessTestLabelPrintStatusText;
    private TextView businessTestLabelPrintErrorText;
    private TextView formalLabelPrintNoticeText;
    private TextView formalLabelPrintStatusText;
    private TextView formalLabelPrintErrorText;
    private TextView workRequestHintText;
    private TextView workRequestStatusText;
    private TextView k319BluetoothStatusText;
    private TextView k319PermissionStatusText;
    private TextView k319SelectedDeviceText;
    private TextView k319ConnectionStatusText;
    private TextView k319RecentErrorText;
    private TextView k319PrintStatusText;
    private TextView k319PrintErrorText;
    private LinearLayout loginCard;
    private LinearLayout scanCard;
    private LinearLayout submitResultActionsCard;
    private LinearLayout horizontalLabelPreviewCard;
    private LinearLayout workRequestCard;
    private Button testConnectionButton;
    private Button loginButton;
    private Button logoutButton;
    private Button querySceneButton;
    private Button inboundSceneButton;
    private Button outsourceIssueSceneButton;
    private Button outsourceReturnSceneButton;
    private Button productionIssueSceneButton;
    private Button productionOutputSceneButton;
    private Button exportOutboundSceneButton;
    private Button recentRecordsButton;
    private Button settingsAccountButton;
    private Button k319DeviceTestButton;
    private Button backHomeFromScanButton;
    private Button backHomeFromRecentButton;
    private Button backHomeFromSettingsButton;
    private Button backSettingsFromK319Button;
    private Button returnHomeAfterSubmitButton;
    private Button continueScanButton;
    private Button viewRecentAfterSubmitButton;
    private Button queryQrButton;
    private Button clearScanButton;
    private Button submitScanButton;
    private Button submitWorkRequestButton;
    private Button refreshK319PairedDevicesButton;
    private Button connectK319Button;
    private Button disconnectK319Button;
    private Button printK319FixedLabelButton;
    private Button connectK319FromLabelButton;
    private Button printK319BusinessTestLabelButton;
    private Button printK319FormalLabelButton;
    private EditText workQuantityInput;
    private Spinner workUnitSpinner;
    private EditText workUnitOtherInput;
    private Spinner workLocationSpinner;
    private EditText workLocationOtherInput;
    private EditText workRemarkInput;
    private EditText workPhotoEvidenceInput;
    private Spinner workPrioritySpinner;
    private Spinner k319DeviceSpinner;
    private String selectedActionCode = "query";
    private String unitDefaultActionCode = "";
    private String locationOptionsActionCode = "";
    private String lastScanContent = "";
    private long lastScanAt = 0;
    private ScanAnalysis lastScanAnalysis;
    private QrLookupResult lastLookupResult;
    private JSONObject lastMatchedItem;
    private String lastMatchedKeyword = "";
    private LabelPreviewData lastHorizontalLabelPreviewData;
    private Bitmap inlineLabelPreviewBitmap;
    private Bitmap fullScreenLabelPreviewBitmap;
    private final ScanEventLinkState lastSubmittedScanEvent = new ScanEventLinkState();
    private final ArrayList<BluetoothDevice> k319PairedDevices = new ArrayList<>();
    private final K319BluetoothSppClient k319Client = new K319BluetoothSppClient();
    private ArrayAdapter<String> k319DeviceAdapter;
    private BluetoothAdapter bluetoothAdapter;
    private BluetoothDevice selectedK319Device;
    private boolean k319Connecting = false;
    private boolean k319Printing = false;
    private boolean formalPrintInProgress = false;
    private String currentFormalPrintRecordId = "";
    private String currentFormalPrintClientRequestId = "";
    private boolean k319AutoConnectAttempted = false;
    private AlertDialog homeBackConfirmDialog;
    private View currentVisiblePage;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        bindViews();
        installLanguageMenu();
        configureWorkRequestUnitSpinner();
        configureWorkRequestLocationSpinner();
        configureActionSpinner();
        configureWorkRequestPrioritySpinner();
        configureK319DeviceSpinner();
        loadSavedValues();
        wireActions();
        refreshAuthState();
        showHomePage();
        refreshLegacySessionPermissions();
        scheduleAutoConnectLastK319();
    }

    @Override
    protected void onPause() {
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        hideFullScreenLabelPreview();
        recycleLabelPreviewBitmaps();
        releaseK319Connection("");
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (isFullScreenLabelPreviewVisible()) {
            hideFullScreenLabelPreview();
            return;
        }
        if (currentVisiblePage == k319DeviceTestPage) {
            showSettingsPage();
            return;
        }
        if (currentVisiblePage != null && currentVisiblePage != homePage) {
            showHomePage();
            return;
        }
        confirmMoveTaskToBack();
    }

    private void confirmMoveTaskToBack() {
        if (homeBackConfirmDialog != null && homeBackConfirmDialog.isShowing()) {
            return;
        }
        AlertDialog.Builder builder = new AlertDialog.Builder(this);
        builder.setTitle(R.string.home_back_confirm_title);
        builder.setMessage(R.string.home_back_confirm_message);
        builder.setPositiveButton(R.string.home_back_confirm_positive, (dialog, which) -> moveTaskToBack(true));
        builder.setNegativeButton(R.string.home_back_confirm_negative, null);
        homeBackConfirmDialog = builder.show();
    }

    private void bindViews() {
        homePage = (ScrollView) findViewById(R.id.homePage);
        scanPage = (ScrollView) findViewById(R.id.scanPage);
        recentPage = (ScrollView) findViewById(R.id.recentPage);
        settingsPage = (ScrollView) findViewById(R.id.settingsPage);
        k319DeviceTestPage = (ScrollView) findViewById(R.id.k319DeviceTestPage);
        serverAddressInput = (EditText) findViewById(R.id.serverAddressInput);
        emailInput = (EditText) findViewById(R.id.emailInput);
        passwordInput = (EditText) findViewById(R.id.passwordInput);
        topServerStatusText = (TextView) findViewById(R.id.topServerStatusText);
        topLoginStatusText = (TextView) findViewById(R.id.topLoginStatusText);
        topTokenStatusText = (TextView) findViewById(R.id.topTokenStatusText);
        connectionStatusText = (TextView) findViewById(R.id.connectionStatusText);
        loginStatusText = (TextView) findViewById(R.id.loginStatusText);
        homeStatusText = (TextView) findViewById(R.id.homeStatusText);
        actionSpinner = (Spinner) findViewById(R.id.actionSpinner);
        scanInput = (EditText) findViewById(R.id.scanInput);
        scenarioTitleText = (TextView) findViewById(R.id.scenarioTitleText);
        scenarioDescriptionText = (TextView) findViewById(R.id.scenarioDescriptionText);
        actionHintText = (TextView) findViewById(R.id.actionHintText);
        lastScanText = (TextView) findViewById(R.id.lastScanText);
        scanStatusText = (TextView) findViewById(R.id.scanStatusText);
        qrDetailText = (TextView) findViewById(R.id.qrDetailText);
        submitStatusText = (TextView) findViewById(R.id.submitStatusText);
        recentSubmissionsText = (TextView) findViewById(R.id.recentSubmissionsText);
        recentRecordRows = (LinearLayout) findViewById(R.id.recentRecordRows);
        qrBoundaryText = (TextView) findViewById(R.id.qrBoundaryText);
        horizontalLabelQrPreviewView = (HorizontalLabelQrPreviewView) findViewById(R.id.horizontalLabelQrPreviewView);
        horizontalLabelQrShortCodeText = (TextView) findViewById(R.id.horizontalLabelQrShortCodeText);
        horizontalLabelLogoText = (TextView) findViewById(R.id.horizontalLabelLogoText);
        horizontalLabelTitleText = (TextView) findViewById(R.id.horizontalLabelTitleText);
        horizontalLabelCodeText = (TextView) findViewById(R.id.horizontalLabelCodeText);
        horizontalLabelObjectTypeText = (TextView) findViewById(R.id.horizontalLabelObjectTypeText);
        horizontalLabelNameText = (TextView) findViewById(R.id.horizontalLabelNameText);
        horizontalLabelBatchText = (TextView) findViewById(R.id.horizontalLabelBatchText);
        horizontalLabelWeightText = (TextView) findViewById(R.id.horizontalLabelWeightText);
        horizontalLabelManualText = (TextView) findViewById(R.id.horizontalLabelManualText);
        horizontalLabelLocationText = (TextView) findViewById(R.id.horizontalLabelLocationText);
        horizontalLabelSourceText = (TextView) findViewById(R.id.horizontalLabelSourceText);
        horizontalLabelTimeText = (TextView) findViewById(R.id.horizontalLabelTimeText);
        horizontalLabelBoundaryText = (TextView) findViewById(R.id.horizontalLabelBoundaryText);
        horizontalLabelPreviewNoteText = (TextView) findViewById(R.id.horizontalLabelPreviewNoteText);
        horizontalLabelBitmapPreviewImage = (ImageView) findViewById(R.id.horizontalLabelBitmapPreviewImage);
        fullScreenLabelPreviewOverlay = (FrameLayout) findViewById(R.id.fullScreenLabelPreviewOverlay);
        fullScreenLabelPreviewViewport = (FrameLayout) findViewById(R.id.fullScreenLabelPreviewViewport);
        fullScreenLabelPreviewSurface = (LinearLayout) findViewById(R.id.fullScreenLabelPreviewSurface);
        fullScreenLabelBitmapPreviewImage = (ImageView) findViewById(R.id.fullScreenLabelBitmapPreviewImage);
        fullScreenLabelQrPreviewView = (HorizontalLabelQrPreviewView) findViewById(R.id.fullScreenLabelQrPreviewView);
        fullScreenLabelQrShortCodeText = (TextView) findViewById(R.id.fullScreenLabelQrShortCodeText);
        fullScreenLabelLogoText = (TextView) findViewById(R.id.fullScreenLabelLogoText);
        fullScreenLabelTitleText = (TextView) findViewById(R.id.fullScreenLabelTitleText);
        fullScreenLabelCodeText = (TextView) findViewById(R.id.fullScreenLabelCodeText);
        fullScreenLabelObjectTypeText = (TextView) findViewById(R.id.fullScreenLabelObjectTypeText);
        fullScreenLabelNameText = (TextView) findViewById(R.id.fullScreenLabelNameText);
        fullScreenLabelBatchText = (TextView) findViewById(R.id.fullScreenLabelBatchText);
        fullScreenLabelWeightText = (TextView) findViewById(R.id.fullScreenLabelWeightText);
        fullScreenLabelManualText = (TextView) findViewById(R.id.fullScreenLabelManualText);
        fullScreenLabelLocationText = (TextView) findViewById(R.id.fullScreenLabelLocationText);
        fullScreenLabelBoundaryText = (TextView) findViewById(R.id.fullScreenLabelBoundaryText);
        businessTestLabelPrintStatusText = (TextView) findViewById(R.id.businessTestLabelPrintStatusText);
        businessTestLabelPrintErrorText = (TextView) findViewById(R.id.businessTestLabelPrintErrorText);
        workRequestHintText = (TextView) findViewById(R.id.workRequestHintText);
        workRequestStatusText = (TextView) findViewById(R.id.workRequestStatusText);
        k319BluetoothStatusText = (TextView) findViewById(R.id.k319BluetoothStatusText);
        k319PermissionStatusText = (TextView) findViewById(R.id.k319PermissionStatusText);
        k319SelectedDeviceText = (TextView) findViewById(R.id.k319SelectedDeviceText);
        k319ConnectionStatusText = (TextView) findViewById(R.id.k319ConnectionStatusText);
        k319RecentErrorText = (TextView) findViewById(R.id.k319RecentErrorText);
        k319PrintStatusText = (TextView) findViewById(R.id.k319PrintStatusText);
        k319PrintErrorText = (TextView) findViewById(R.id.k319PrintErrorText);
        loginCard = (LinearLayout) findViewById(R.id.loginCard);
        scanCard = (LinearLayout) findViewById(R.id.scanCard);
        submitResultActionsCard = (LinearLayout) findViewById(R.id.submitResultActionsCard);
        horizontalLabelPreviewCard = (LinearLayout) findViewById(R.id.horizontalLabelPreviewCard);
        workRequestCard = (LinearLayout) findViewById(R.id.workRequestCard);
        testConnectionButton = (Button) findViewById(R.id.testConnectionButton);
        loginButton = (Button) findViewById(R.id.loginButton);
        logoutButton = (Button) findViewById(R.id.logoutButton);
        querySceneButton = (Button) findViewById(R.id.querySceneButton);
        inboundSceneButton = (Button) findViewById(R.id.inboundSceneButton);
        outsourceIssueSceneButton = (Button) findViewById(R.id.outsourceIssueSceneButton);
        outsourceReturnSceneButton = (Button) findViewById(R.id.outsourceReturnSceneButton);
        productionIssueSceneButton = (Button) findViewById(R.id.productionIssueSceneButton);
        productionOutputSceneButton = (Button) findViewById(R.id.productionOutputSceneButton);
        exportOutboundSceneButton = (Button) findViewById(R.id.exportOutboundSceneButton);
        recentRecordsButton = (Button) findViewById(R.id.recentRecordsButton);
        settingsAccountButton = (Button) findViewById(R.id.settingsAccountButton);
        k319DeviceTestButton = (Button) findViewById(R.id.k319DeviceTestButton);
        backHomeFromScanButton = (Button) findViewById(R.id.backHomeFromScanButton);
        backHomeFromRecentButton = (Button) findViewById(R.id.backHomeFromRecentButton);
        backHomeFromSettingsButton = (Button) findViewById(R.id.backHomeFromSettingsButton);
        backSettingsFromK319Button = (Button) findViewById(R.id.backSettingsFromK319Button);
        returnHomeAfterSubmitButton = (Button) findViewById(R.id.returnHomeAfterSubmitButton);
        continueScanButton = (Button) findViewById(R.id.continueScanButton);
        viewRecentAfterSubmitButton = (Button) findViewById(R.id.viewRecentAfterSubmitButton);
        queryQrButton = (Button) findViewById(R.id.queryQrButton);
        clearScanButton = (Button) findViewById(R.id.clearScanButton);
        submitScanButton = (Button) findViewById(R.id.submitScanButton);
        submitWorkRequestButton = (Button) findViewById(R.id.submitWorkRequestButton);
        refreshK319PairedDevicesButton = (Button) findViewById(R.id.refreshK319PairedDevicesButton);
        connectK319Button = (Button) findViewById(R.id.connectK319Button);
        disconnectK319Button = (Button) findViewById(R.id.disconnectK319Button);
        printK319FixedLabelButton = (Button) findViewById(R.id.printK319FixedLabelButton);
        connectK319FromLabelButton = (Button) findViewById(R.id.connectK319FromLabelButton);
        printK319BusinessTestLabelButton = (Button) findViewById(R.id.printK319BusinessTestLabelButton);
        printK319FormalLabelButton = (Button) findViewById(R.id.printK319FormalLabelButton);
        formalLabelPrintNoticeText = (TextView) findViewById(R.id.formalLabelPrintNoticeText);
        formalLabelPrintStatusText = (TextView) findViewById(R.id.formalLabelPrintStatusText);
        formalLabelPrintErrorText = (TextView) findViewById(R.id.formalLabelPrintErrorText);
        workQuantityInput = (EditText) findViewById(R.id.workQuantityInput);
        workUnitSpinner = (Spinner) findViewById(R.id.workUnitSpinner);
        workUnitOtherInput = (EditText) findViewById(R.id.workUnitOtherInput);
        workLocationSpinner = (Spinner) findViewById(R.id.workLocationSpinner);
        workLocationOtherInput = (EditText) findViewById(R.id.workLocationOtherInput);
        workRemarkInput = (EditText) findViewById(R.id.workRemarkInput);
        workPhotoEvidenceInput = (EditText) findViewById(R.id.workPhotoEvidenceInput);
        workPrioritySpinner = (Spinner) findViewById(R.id.workPrioritySpinner);
        k319DeviceSpinner = (Spinner) findViewById(R.id.k319DeviceSpinner);
    }

    private void configureActionSpinner() {
        ArrayAdapter<String> adapter = new LanguageAdapter(ACTION_SCENE_LABELS);
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        actionSpinner.setAdapter(adapter);

        selectedActionCode = prefs.getString(KEY_ACTION_CODE, "query");
        actionSpinner.setSelection(indexOfAction(selectedActionCode));
        actionSpinner.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int position, long id) {
                String previousActionCode = selectedActionCode;
                selectedActionCode = ACTION_CODES[position];
                if (!selectedActionCode.equals(previousActionCode)) {
                    clearLastSubmittedScanEventLink();
                }
                prefs.edit().putString(KEY_ACTION_CODE, selectedActionCode).apply();
                updateScenarioPresentation();
                updateActionHint();
                updateBoundaryText(null);
                updateSubmitButtonState();
                updateWorkRequestPresentation();
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) {
                selectedActionCode = "query";
                clearLastSubmittedScanEventLink();
                updateScenarioPresentation();
                updateActionHint();
                updateBoundaryText(null);
                updateSubmitButtonState();
                updateWorkRequestPresentation();
            }
        });
    }

    private void configureWorkRequestUnitSpinner() {
        ArrayAdapter<String> adapter = new LanguageAdapter(WORK_REQUEST_UNIT_LABELS);
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        workUnitSpinner.setAdapter(adapter);
        workUnitSpinner.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int position, long id) {
                updateWorkUnitOtherVisibility();
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) {
                updateWorkUnitOtherVisibility();
            }
        });
    }

    private void configureWorkRequestLocationSpinner() {
        workLocationSpinner.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int position, long id) {
                updateWorkLocationOtherVisibility();
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) {
                updateWorkLocationOtherVisibility();
            }
        });
    }

    private void configureWorkRequestPrioritySpinner() {
        ArrayAdapter<String> adapter = new LanguageAdapter(WORK_REQUEST_PRIORITY_LABELS);
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        workPrioritySpinner.setAdapter(adapter);
        workPrioritySpinner.setSelection(0);
    }

    private void configureK319DeviceSpinner() {
        k319DeviceAdapter = new ArrayAdapter<>(
            this,
            android.R.layout.simple_spinner_item,
            new ArrayList<String>()
        );
        k319DeviceAdapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        k319DeviceSpinner.setAdapter(k319DeviceAdapter);
        k319DeviceSpinner.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int position, long id) {
                selectedK319Device = position >= 0 && position < k319PairedDevices.size()
                    ? k319PairedDevices.get(position)
                    : null;
                updateK319SelectedDeviceText();
                updateK319Buttons();
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) {
                selectedK319Device = null;
                updateK319SelectedDeviceText();
                updateK319Buttons();
            }
        });
    }

    private void updateWorkUnitDefaultForScene() {
        if (workUnitSpinner == null) return;
        if (selectedActionCode.equals(unitDefaultActionCode)) return;
        unitDefaultActionCode = selectedActionCode;
        String defaultUnit = defaultUnitForAction(selectedActionCode);
        workUnitSpinner.setSelection(indexOfValue(WORK_REQUEST_UNIT_LABELS, defaultUnit));
        if (workUnitOtherInput != null) {
            workUnitOtherInput.setText("");
        }
        updateWorkUnitOtherVisibility();
    }

    private String defaultUnitForAction(String actionCode) {
        if ("production_output".equals(actionCode) || "export_outbound".equals(actionCode)) {
            return "件";
        }
        return "kg";
    }

    private void updateWorkRequestLocationOptions() {
        if (workLocationSpinner == null) return;
        if (selectedActionCode.equals(locationOptionsActionCode)) return;
        locationOptionsActionCode = selectedActionCode;
        String[] labels = locationOptionsForAction(selectedActionCode);
        ArrayAdapter<String> adapter = new LanguageAdapter(labels);
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        workLocationSpinner.setAdapter(adapter);
        workLocationSpinner.setSelection(0);
        if (workLocationOtherInput != null) {
            workLocationOtherInput.setText("");
        }
        updateWorkLocationOtherVisibility();
    }

    private String[] locationOptionsForAction(String actionCode) {
        if ("inbound".equals(actionCode)) {
            return new String[] {"原料平库", "待检区", "外发暂存区", WORK_LOCATION_OTHER_LABEL};
        }
        if ("outsource_issue".equals(actionCode)) {
            return new String[] {"原料平库", "外发暂存区", "装车区", WORK_LOCATION_OTHER_LABEL};
        }
        if ("outsource_return".equals(actionCode)) {
            return new String[] {"外发暂存区", "待检区", "原料平库", WORK_LOCATION_OTHER_LABEL};
        }
        if ("production_issue".equals(actionCode)) {
            return new String[] {"原料平库", "生产现场", WORK_LOCATION_OTHER_LABEL};
        }
        if ("production_output".equals(actionCode)) {
            return new String[] {"生产现场", "待检区", "成品仓", WORK_LOCATION_OTHER_LABEL};
        }
        if ("export_outbound".equals(actionCode)) {
            return new String[] {"成品仓", "装车区", WORK_LOCATION_OTHER_LABEL};
        }
        return new String[] {"原料平库", "成品仓", "待检区", "不合格品区", "外发暂存区", "生产现场", "装车区", WORK_LOCATION_OTHER_LABEL};
    }

    private int indexOfValue(String[] values, String value) {
        for (int index = 0; index < values.length; index += 1) {
            if (values[index].equals(value)) return index;
        }
        return 0;
    }

    private void updateWorkUnitOtherVisibility() {
        if (workUnitSpinner == null || workUnitOtherInput == null) return;
        String selected = selectedSpinnerText(workUnitSpinner);
        workUnitOtherInput.setVisibility(WORK_UNIT_OTHER_LABEL.equals(selected) ? View.VISIBLE : View.GONE);
    }

    private void updateWorkLocationOtherVisibility() {
        if (workLocationSpinner == null || workLocationOtherInput == null) return;
        String selected = selectedSpinnerText(workLocationSpinner);
        workLocationOtherInput.setVisibility(WORK_LOCATION_OTHER_LABEL.equals(selected) ? View.VISIBLE : View.GONE);
    }

    private String selectedSpinnerText(Spinner spinner) {
        if (spinner == null || spinner.getSelectedItem() == null) return "";
        return spinner.getSelectedItem().toString();
    }

    private void loadSavedValues() {
        serverAddressInput.setText(prefs.getString(KEY_SERVER_BASE, ""));
        emailInput.setText(prefs.getString(KEY_USER_EMAIL, ""));
        connectionStatusText.setText("模拟器请填 http://10.0.2.2:3001。真机设置 USB 端口转发后，请填 http://127.0.0.1:3001。");
        loginStatusText.setText("请先测试服务器连接，再使用本地演示账号登录。");
        lastScanText.setText("最近扫码内容：未输入");
        scanStatusText.setText("请先选择动作，再扫码或手动输入二维码。按 Enter 只展示扫码内容，不会自动提交。");
        qrDetailText.setText("二维码详情：待查询");
        hideHorizontalLabelPreview();
        submitStatusText.setText("提交状态：待扫码。提交按钮只创建扫码流水，不生成库存流水。");
        workRequestStatusText.setText("办理入库、出库或生产领用时，可提交作业申请。");
        showK319ConnectionStatus("连接状态：未检查。请进入页面后刷新已配对设备。", null);
        showK319RecentError("最近错误：无。当前仅为连接测试，不影响业务数据。", null);
        showK319PrintStatus("打印状态：请先连接 K319 后再打印测试标签。", null);
        showK319PrintError("最近打印错误：无。固定测试标签仅用于 76mm x 130mm 纸张验证，不影响业务数据。", null);
        updateK319SelectedDeviceText();
        updateScenarioPresentation();
        updateActionHint();
        updateBoundaryText(null);
        updateWorkRequestPresentation();
        renderRecentSubmissions();
        hideSubmitResultActions();
        updateSubmitButtonState();
    }

    private void wireActions() {
        testConnectionButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                saveAndTestConnection();
            }
        });

        loginButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                login();
            }
        });

        logoutButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                logout();
            }
        });

        querySceneButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                selectWorkbenchAction("query");
            }
        });

        inboundSceneButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                selectWorkbenchAction("inbound");
            }
        });

        outsourceIssueSceneButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                selectWorkbenchAction("outsource_issue");
            }
        });

        outsourceReturnSceneButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                selectWorkbenchAction("outsource_return");
            }
        });

        productionIssueSceneButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                selectWorkbenchAction("production_issue");
            }
        });

        productionOutputSceneButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                selectWorkbenchAction("production_output");
            }
        });

        exportOutboundSceneButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                selectWorkbenchAction("export_outbound");
            }
        });

        recentRecordsButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                showRecentPage();
            }
        });

        settingsAccountButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                showSettingsPage();
            }
        });

        k319DeviceTestButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                showK319DeviceTestPage();
            }
        });

        backHomeFromScanButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                showHomePage();
            }
        });

        backHomeFromRecentButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                showHomePage();
            }
        });

        backHomeFromSettingsButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                showHomePage();
            }
        });

        backSettingsFromK319Button.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                showK319RecentError("最近错误：无。已返回设置页，K319 连接保持；可手动断开或退出 App 后释放。", null);
                showSettingsPage();
            }
        });

        returnHomeAfterSubmitButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                showHomePage();
            }
        });

        continueScanButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                hideSubmitResultActions();
                showScanPage();
            }
        });

        viewRecentAfterSubmitButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                showRecentPage();
            }
        });

        scanInput.setOnKeyListener(new View.OnKeyListener() {
            @Override
            public boolean onKey(View view, int keyCode, KeyEvent event) {
                if (keyCode == KeyEvent.KEYCODE_ENTER && event.getAction() == KeyEvent.ACTION_UP) {
                    captureScanContent("已读取扫码内容。请核对后点击“查询二维码详情”。", false);
                    return true;
                }
                return false;
            }
        });

        queryQrButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                queryQrDetail();
            }
        });

        clearScanButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                clearScanInput();
            }
        });

        submitScanButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                confirmSubmitScanEvent();
            }
        });

        submitWorkRequestButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                confirmSubmitWorkRequest();
            }
        });

        refreshK319PairedDevicesButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                refreshK319PairedDevices();
            }
        });

        connectK319Button.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                connectK319Device();
            }
        });

        disconnectK319Button.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                disconnectK319Device("已断开 K319 测试连接。");
            }
        });

        printK319FixedLabelButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                printK319FixedTestLabel();
            }
        });

        if (connectK319FromLabelButton != null) {
            connectK319FromLabelButton.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View view) {
                    connectK319FromLabelPage();
                }
            });
        }

        printK319BusinessTestLabelButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                confirmPrintK319BusinessTestLabel();
            }
        });

        if (printK319FormalLabelButton != null) {
            printK319FormalLabelButton.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View view) {
                    confirmPrintK319FormalLabel();
                }
            });
        }

        if (horizontalLabelPreviewCard != null) {
            horizontalLabelPreviewCard.setClickable(true);
            horizontalLabelPreviewCard.setFocusable(true);
            horizontalLabelPreviewCard.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View view) {
                    showFullScreenLabelPreview(view);
                }
            });
        }

        findViewById(R.id.closeLabelPreviewButton).setOnClickListener(view -> hideFullScreenLabelPreview());
        if (fullScreenLabelPreviewOverlay != null) {
            fullScreenLabelPreviewOverlay.setClickable(true);
            fullScreenLabelPreviewOverlay.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View view) {
                    hideFullScreenLabelPreview();
                }
            });
        }

        if (fullScreenLabelPreviewSurface != null) {
            fullScreenLabelPreviewSurface.setClickable(true);
            fullScreenLabelPreviewSurface.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View view) {
                    hideFullScreenLabelPreview();
                }
            });
        }
    }

    private int indexOfAction(String actionCode) {
        for (int index = 0; index < ACTION_CODES.length; index += 1) {
            if (ACTION_CODES[index].equals(actionCode)) return index;
        }
        return 0;
    }

    private String sceneLabel(String actionCode) {
        return ACTION_SCENE_LABELS[indexOfAction(actionCode)];
    }

    private String sceneDescription(String actionCode) {
        return ACTION_SCENE_DESCRIPTIONS[indexOfAction(actionCode)];
    }

    private void selectWorkbenchAction(String actionCode) {
        String previousActionCode = selectedActionCode;
        selectedActionCode = actionCode;
        if (!selectedActionCode.equals(previousActionCode)) {
            clearLastSubmittedScanEventLink();
        }
        prefs.edit().putString(KEY_ACTION_CODE, selectedActionCode).apply();
        int actionIndex = indexOfAction(actionCode);
        if (actionSpinner.getSelectedItemPosition() != actionIndex) {
            actionSpinner.setSelection(actionIndex);
        }
        updateScenarioPresentation();
        updateActionHint();
        updateBoundaryText(lastMatchedItem);
        updateWorkRequestPresentation();
        updateSubmitButtonState();
        hideSubmitResultActions();
        showScanPage();
        showScanStatus("已选择：" + sceneLabel(actionCode) + "。请扫码或手动输入二维码。点击大按钮不会自动提交。", true);
        focusScanInput();
    }

    private void clearLastSubmittedScanEventLink() {
        lastSubmittedScanEvent.clear();
    }

    private void showHomePage() {
        refreshAuthState();
        showOnlyPage(homePage);
        scrollPageToTop(homePage);
    }

    private void showScanPage() {
        showOnlyPage(scanPage);
        scrollPageToTop(scanPage);
        focusScanInput();
    }

    private void showRecentPage() {
        renderRecentSubmissions();
        showOnlyPage(recentPage);
        scrollPageToTop(recentPage);
    }

    private void showSettingsPage() {
        refreshAuthState();
        showOnlyPage(settingsPage);
        scrollPageToTop(settingsPage);
    }

    private void showK319DeviceTestPage() {
        refreshK319BluetoothState();
        refreshK319PairedDevices();
        showOnlyPage(k319DeviceTestPage);
        scrollPageToTop(k319DeviceTestPage);
    }

    private void showOnlyPage(View activePage) {
        hideFullScreenLabelPreview();
        currentVisiblePage = activePage;
        if (homePage != null) homePage.setVisibility(activePage == homePage ? View.VISIBLE : View.GONE);
        if (scanPage != null) scanPage.setVisibility(activePage == scanPage ? View.VISIBLE : View.GONE);
        if (recentPage != null) recentPage.setVisibility(activePage == recentPage ? View.VISIBLE : View.GONE);
        if (settingsPage != null) settingsPage.setVisibility(activePage == settingsPage ? View.VISIBLE : View.GONE);
        if (k319DeviceTestPage != null) k319DeviceTestPage.setVisibility(activePage == k319DeviceTestPage ? View.VISIBLE : View.GONE);
    }

    private void scrollPageToTop(final ScrollView page) {
        if (page == null) return;
        page.post(new Runnable() {
            @Override
            public void run() {
                page.smoothScrollTo(0, 0);
            }
        });
    }

    private void refreshK319BluetoothState() {
        bluetoothAdapter = BluetoothAdapter.getDefaultAdapter();
        if (bluetoothAdapter == null) {
            setK319StatusText(k319BluetoothStatusText, "蓝牙状态：蓝牙不可用。当前设备不支持蓝牙连接测试。", false);
            setK319StatusText(k319PermissionStatusText, "权限状态：未检查。蓝牙不可用时不会申请权限。", null);
            showK319ConnectionStatus("连接状态：蓝牙不可用。", false);
            updateK319Buttons();
            return;
        }

        boolean hasBluetoothPermission = hasPermission(Manifest.permission.BLUETOOTH);
        boolean hasAdminPermission = hasPermission(Manifest.permission.BLUETOOTH_ADMIN);
        String permissionText = "权限状态："
            + "BLUETOOTH=" + (hasBluetoothPermission ? "已授予" : "缺失")
            + "；BLUETOOTH_ADMIN=" + (hasAdminPermission ? "已授予" : "缺失")
            + "。本阶段只读取已配对设备，不主动扫描附近设备。";
        setK319StatusText(k319PermissionStatusText, permissionText, hasBluetoothPermission && hasAdminPermission);

        if (!hasBluetoothPermission || !hasAdminPermission) {
            setK319StatusText(k319BluetoothStatusText, "蓝牙状态：权限缺失，暂不能读取已配对设备。", false);
            showK319ConnectionStatus("连接状态：权限缺失。", false);
            updateK319Buttons();
            return;
        }

        boolean enabled;
        try {
            enabled = bluetoothAdapter.isEnabled();
        } catch (SecurityException error) {
            setK319StatusText(k319BluetoothStatusText, "蓝牙状态：权限被系统拒绝，无法读取蓝牙开关状态。", false);
            showK319ConnectionStatus("连接状态：权限缺失。", false);
            updateK319Buttons();
            return;
        }

        setK319StatusText(k319BluetoothStatusText, enabled ? "蓝牙状态：可用，已开启。" : "蓝牙状态：可用，但未开启。", enabled);
        if (!enabled) {
            showK319ConnectionStatus("连接状态：蓝牙未开启。请先在系统设置中开启蓝牙。", false);
        } else if (isActiveK319Connection()) {
            BluetoothDevice device = k319Client.getConnectedDevice();
            showK319ConnectionStatus("连接状态：已连接。\n设备：" + bluetoothDeviceLabel(device) + "\n当前可用于固定测试标签和扫码页业务测试标签，不写入业务数据。", true);
        } else if (isK319ClientConnected()) {
            BluetoothDevice device = k319Client.getConnectedDevice();
            showK319ConnectionStatus("连接状态：设备未确认是 K319。请断开后重新选择 K319。\n当前设备：" + bluetoothDeviceLabel(device), false);
        } else {
            showK319ConnectionStatus("连接状态：已断开。请选择已配对的 K319 后手动连接。", null);
        }
        updateK319Buttons();
    }

    private void refreshK319PairedDevices() {
        refreshK319BluetoothState();
        k319PairedDevices.clear();
        if (k319DeviceAdapter != null) {
            k319DeviceAdapter.clear();
        }
        selectedK319Device = null;

        if (bluetoothAdapter == null) {
            showK319RecentError("最近错误：蓝牙不可用。当前仅为测试连接，不影响业务数据。", false);
            finishRefreshK319Devices();
            return;
        }
        if (!hasPermission(Manifest.permission.BLUETOOTH) || !hasPermission(Manifest.permission.BLUETOOTH_ADMIN)) {
            showK319RecentError("最近错误：没有蓝牙权限。当前仅为测试连接，不影响业务数据。", false);
            finishRefreshK319Devices();
            return;
        }
        try {
            if (!bluetoothAdapter.isEnabled()) {
                showK319RecentError("最近错误：蓝牙未开启。当前仅为测试连接，不影响业务数据。", false);
                finishRefreshK319Devices();
                return;
            }

            Set<BluetoothDevice> bondedDevices = bluetoothAdapter.getBondedDevices();
            if (bondedDevices != null) {
                k319PairedDevices.addAll(bondedDevices);
            }
            Collections.sort(k319PairedDevices, new Comparator<BluetoothDevice>() {
                @Override
                public int compare(BluetoothDevice left, BluetoothDevice right) {
                    return bluetoothDeviceLabel(left).compareToIgnoreCase(bluetoothDeviceLabel(right));
                }
            });
            for (BluetoothDevice device : k319PairedDevices) {
                k319DeviceAdapter.add(bluetoothDeviceLabel(device));
            }
        } catch (SecurityException error) {
            showK319RecentError("最近错误：系统拒绝读取已配对设备，请检查蓝牙权限。当前仅为测试连接，不影响业务数据。", false);
            finishRefreshK319Devices();
            return;
        }

        if (k319PairedDevices.isEmpty()) {
            showK319RecentError("最近错误：没有已配对蓝牙设备。请先在 Android 系统设置中配对 K319。当前仅为测试连接，不影响业务数据。", false);
        } else {
            selectedK319Device = k319PairedDevices.get(0);
            k319DeviceSpinner.setSelection(0);
            showK319RecentError("最近错误：无。已刷新已配对设备 " + k319PairedDevices.size() + " 台。", true);
        }
        finishRefreshK319Devices();
    }

    private void finishRefreshK319Devices() {
        if (k319DeviceAdapter != null) {
            k319DeviceAdapter.notifyDataSetChanged();
        }
        updateK319SelectedDeviceText();
        updateK319Buttons();
    }

    private void scheduleAutoConnectLastK319() {
        if (homePage == null) return;
        homePage.postDelayed(new Runnable() {
            @Override
            public void run() {
                attemptAutoConnectLastK319();
            }
        }, 600L);
    }

    private void attemptAutoConnectLastK319() {
        if (k319AutoConnectAttempted || k319Connecting || k319Printing || isActiveK319Connection()) return;
        k319AutoConnectAttempted = true;
        BluetoothDevice device = findSavedK319Device();
        if (device == null) return;
        selectedK319Device = device;
        updateK319SelectedDeviceText();
        showK319RecentError("最近错误：正在尝试自动连接上次 K319。自动连接不影响扫码和业务数据。", null);
        if (lastHorizontalLabelPreviewData != null) {
            showBusinessTestLabelPrintStatus("业务测试打印：正在尝试连接上次 K319，不会清空当前标签预览。", null);
        }
        connectK319Device();
    }

    private void connectK319FromLabelPage() {
        if (lastHorizontalLabelPreviewData == null) {
            showBusinessTestLabelPrintStatus("业务测试打印：请先查询并命中内部二维码台账。", false);
            return;
        }
        if (isActiveK319Connection()) {
            showBusinessTestLabelPrintStatus("业务测试打印：K319 已连接。请核对预览后点击测试打印。", true);
            updateBusinessTestLabelPrintButton();
            return;
        }
        if (k319Connecting) {
            showBusinessTestLabelPrintStatus("业务测试打印：正在连接打印机，请稍候。", null);
            return;
        }
        BluetoothDevice device = findSavedK319Device();
        if (device == null) {
            showBusinessTestLabelPrintStatus("业务测试打印：没有可重连的历史 K319。", false);
            showBusinessTestLabelPrintError("最近测试打印错误：请先到 K319 蓝牙连接测试页选择并连接打印机。当前二维码详情和预览已保留。", false);
            updateBusinessTestLabelPrintButton();
            return;
        }
        selectedK319Device = device;
        updateK319SelectedDeviceText();
        showBusinessTestLabelPrintStatus("业务测试打印：正在连接上次 K319，当前扫码详情和预览不会清空。", null);
        showBusinessTestLabelPrintError("最近测试打印错误：无。连接打印机不写后端、不改库存或二维码状态。", null);
        connectK319Device();
    }

    private BluetoothDevice findSavedK319Device() {
        String savedAddress = prefs == null ? "" : prefs.getString(KEY_LAST_K319_DEVICE_ADDRESS, "");
        if (TextUtils.isEmpty(savedAddress)) return null;
        if (bluetoothAdapter == null) {
            bluetoothAdapter = BluetoothAdapter.getDefaultAdapter();
        }
        if (bluetoothAdapter == null) return null;
        if (!hasPermission(Manifest.permission.BLUETOOTH) || !hasPermission(Manifest.permission.BLUETOOTH_ADMIN)) return null;
        try {
            if (!bluetoothAdapter.isEnabled()) return null;
            Set<BluetoothDevice> bondedDevices = bluetoothAdapter.getBondedDevices();
            if (bondedDevices == null) return null;
            for (BluetoothDevice device : bondedDevices) {
                if (savedAddress.equals(safeBluetoothAddress(device)) && isLikelyK319(device)) {
                    return device;
                }
            }
        } catch (SecurityException error) {
            return null;
        }
        return null;
    }

    private void saveLastK319Device(BluetoothDevice device) {
        if (prefs == null || device == null || !isLikelyK319(device)) return;
        String address = safeBluetoothAddress(device);
        if (TextUtils.isEmpty(address)) return;
        prefs.edit().putString(KEY_LAST_K319_DEVICE_ADDRESS, address).apply();
    }

    private void connectK319Device() {
        refreshK319BluetoothState();
        if (bluetoothAdapter == null) {
            showK319RecentError("最近错误：蓝牙不可用。当前仅为测试连接，不影响业务数据。", false);
            return;
        }
        if (!hasPermission(Manifest.permission.BLUETOOTH) || !hasPermission(Manifest.permission.BLUETOOTH_ADMIN)) {
            showK319RecentError("最近错误：没有蓝牙权限。当前仅为测试连接，不影响业务数据。", false);
            return;
        }
        try {
            if (!bluetoothAdapter.isEnabled()) {
                showK319RecentError("最近错误：蓝牙未开启。当前仅为测试连接，不影响业务数据。", false);
                return;
            }
        } catch (SecurityException error) {
            showK319RecentError("最近错误：系统拒绝读取蓝牙状态。当前仅为测试连接，不影响业务数据。", false);
            return;
        }
        if (selectedK319Device == null) {
            showK319RecentError("最近错误：未选择设备。请先从已配对列表中选择 K319。当前仅为测试连接，不影响业务数据。", false);
            return;
        }

        final BluetoothDevice device = selectedK319Device;
        if (!isLikelyK319(device)) {
            showK319RecentError("最近错误：当前设备名称无法确认是 K319，请人工核对。仍将连接已选择设备，本操作不影响业务数据。", null);
        }
        k319Connecting = true;
        showK319ConnectionStatus("连接状态：连接中。正在尝试经典蓝牙 SPP 连接...", null);
        updateK319Buttons();

        runInBackground(new Runnable() {
            @Override
            public void run() {
                try {
                    k319Client.connect(bluetoothAdapter, device, K319_CONNECT_TIMEOUT_MS);
                    postK319ConnectResult(device, "", true);
                } catch (IOException error) {
                    postK319ConnectResult(device, readableK319ConnectError(error), false);
                } catch (SecurityException error) {
                    postK319ConnectResult(device, "没有蓝牙权限或系统拒绝连接。", false);
                }
            }
        });
    }

    private void postK319ConnectResult(final BluetoothDevice device, final String errorMessage, final boolean success) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                k319Connecting = false;
                if (success && k319Client.isConnectedTo(device) && isLikelyK319(device)) {
                    saveLastK319Device(device);
                    showK319ConnectionStatus("连接状态：已连接。\n设备：" + bluetoothDeviceLabel(device) + "\n当前可用于固定测试标签和扫码页业务测试标签，不写入业务数据。", true);
                    showK319RecentError("最近错误：无。K319 测试连接已建立。", true);
                    showK319PrintStatus("打印状态：已连接 K319，可发送 76mm x 130mm 固定测试标签。", true);
                    showK319PrintError("最近打印错误：无。固定测试标签不代表业务标签打印成功。", true);
                    if (lastHorizontalLabelPreviewData != null) {
                        showBusinessTestLabelPrintStatus("业务测试打印：K319 已连接。请核对预览后点击测试打印。", true);
                        if (isCurrentFormalPrintMaterialAllowed()) {
                            showFormalLabelPrintStatus("正式打印：K319 已连接。请核对预览后点击正式打印。", true);
                            showFormalLabelPrintError("正式打印提示：会生成打印记录和审计日志；不等于入库。", null);
                        }
                    }
                } else {
                    if (success) {
                        k319Client.disconnectQuietly();
                    }
                    showK319ConnectionStatus("连接状态：连接失败。", false);
                    String readableMessage = TextUtils.isEmpty(errorMessage) ? "连接未能确认是可写入的 K319 打印机。" : errorMessage;
                    showK319RecentError("最近错误：" + readableMessage + " 当前仅为测试连接，不影响库存、手册余额或二维码状态。", false);
                    showK319PrintStatus("打印状态：请先连接 K319 后再打印测试标签。", false);
                    if (lastHorizontalLabelPreviewData != null) {
                        showBusinessTestLabelPrintStatus("业务测试打印：连接 K319 失败，当前标签预览已保留。", false);
                        showBusinessTestLabelPrintError("最近测试打印错误：" + readableMessage + " 不写后端、不改库存或二维码状态。", false);
                        showFormalLabelPrintStatus("正式打印：连接 K319 失败，未开放正式打印。", false);
                        showFormalLabelPrintError("正式打印提示：" + readableMessage + " 未调用后端正式打印 API。", false);
                    }
                }
                updateK319Buttons();
            }
        });
    }

    private void disconnectK319Device(final String successMessage) {
        if (!isK319ClientConnected()) {
            showK319ConnectionStatus("连接状态：已断开。", null);
            showK319RecentError("最近错误：无。当前没有活动的 K319 测试连接。", null);
            updateK319Buttons();
            return;
        }
        k319Connecting = true;
        showK319ConnectionStatus("连接状态：正在断开...", null);
        updateK319Buttons();
        runInBackground(new Runnable() {
            @Override
            public void run() {
                try {
                    k319Client.disconnect();
                    postK319DisconnectResult(successMessage, true);
                } catch (IOException error) {
                    postK319DisconnectResult("断开失败：" + readableK319ConnectError(error) + " 当前仅为测试连接，不影响业务数据。", false);
                }
            }
        });
    }

    private void postK319DisconnectResult(final String message, final boolean success) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                k319Connecting = false;
                showK319ConnectionStatus(success ? "连接状态：已断开。" : "连接状态：断开失败。", success);
                showK319RecentError("最近错误：" + message + " 当前仅为测试连接，不影响业务数据。", success);
                if (success) {
                    showK319PrintStatus("打印状态：请先连接 K319 后再打印测试标签。", null);
                    if (lastHorizontalLabelPreviewData != null) {
                        showBusinessTestLabelPrintStatus("业务测试打印：K319 已断开。请先到 K319 蓝牙连接测试页连接打印机。", null);
                        showFormalLabelPrintStatus(getString(R.string.k319_formal_no_k319), null);
                        showFormalLabelPrintError("正式打印提示：未连接 K319 时不会创建正式打印记录。", null);
                    }
                }
                updateK319Buttons();
            }
        });
    }

    private void releaseK319Connection(String message) {
        k319Client.disconnectQuietly();
        k319Connecting = false;
        k319Printing = false;
        showK319ConnectionStatus("连接状态：已断开。", null);
        if (!TextUtils.isEmpty(message)) {
            showK319RecentError("最近错误：" + message + " 当前仅为测试连接，不影响业务数据。", null);
        }
        showK319PrintStatus("打印状态：请先连接 K319 后再打印测试标签。", null);
        if (lastHorizontalLabelPreviewData != null) {
            showBusinessTestLabelPrintStatus("业务测试打印：K319 已断开。请先到 K319 蓝牙连接测试页连接打印机。", null);
            showFormalLabelPrintStatus(getString(R.string.k319_formal_no_k319), null);
            showFormalLabelPrintError("正式打印提示：未连接 K319 时不会创建正式打印记录。", null);
        }
        updateK319Buttons();
    }

    private void printK319FixedTestLabel() {
        if (!isK319BluetoothReadyForAction()) {
            showK319PrintStatus("打印状态：无法打印。请确认蓝牙已开启且权限满足。", false);
            showK319PrintError("最近打印错误：蓝牙未就绪。测试标签打印失败仅影响本次设备测试，不影响库存、手册余额或二维码状态。", false);
            return;
        }
        if (selectedK319Device == null) {
            showK319PrintStatus("打印状态：未选择设备。", false);
            showK319PrintError("最近打印错误：请先选择 K319 后再打印测试标签。", false);
            return;
        }
        if (!k319Client.isConnectedTo(selectedK319Device)) {
            showK319PrintStatus("打印状态：请先连接 K319 后再打印测试标签。", false);
            showK319PrintError("最近打印错误：未连接 K319。测试标签打印失败仅影响本次设备测试，不影响库存、手册余额或二维码状态。", false);
            return;
        }
        if (!isLikelyK319(selectedK319Device)) {
            showK319PrintStatus("打印状态：设备名称无法确认是 K319。", false);
            showK319PrintError("最近打印错误：请人工核对设备名称和地址后再打印测试标签。", false);
            return;
        }

        k319Printing = true;
        showK319PrintStatus("打印状态：正在发送 76mm x 130mm 固定测试标签指令...", null);
        showK319PrintError("最近打印错误：无。正在通过经典蓝牙 SPP 写入 CPCL 指令。", null);
        updateK319Buttons();

        runInBackground(new Runnable() {
            @Override
            public void run() {
                try {
                    String cpcl = buildK319FixedTestLabelCpcl();
                    k319Client.write(cpcl.getBytes(StandardCharsets.US_ASCII));
                    postK319PrintResult("", true);
                } catch (IOException error) {
                    postK319PrintResult(readableK319PrintError(error), false);
                } catch (SecurityException error) {
                    postK319PrintResult("没有蓝牙权限或系统拒绝写入打印机。", false);
                }
            }
        });
    }

    private void postK319PrintResult(final String errorMessage, final boolean success) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                k319Printing = false;
                if (success) {
                    showK319PrintStatus("打印状态：固定测试标签指令已发送。请检查 K319 是否实际出纸。此结果不代表业务标签打印成功。", true);
                    showK319PrintError("最近打印错误：无。打印标签不等于入库、扫码确认或库存流水。", true);
                } else {
                    showK319PrintStatus("打印状态：测试标签打印失败，仅影响本次设备测试，不影响库存、手册余额或二维码状态。", false);
                    showK319PrintError("最近打印错误：" + errorMessage, false);
                    if (!isK319ClientConnected()) {
                        showK319ConnectionStatus("连接状态：已断开。打印写入失败后连接已释放。", false);
                    }
                }
                updateK319Buttons();
            }
        });
    }

    private String buildK319FixedTestLabelCpcl() {
        String timestamp = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(new Date());
        StringBuilder builder = new StringBuilder();
        appendCpclLine(builder, "! 0 200 200 " + LABEL_HEIGHT_DOTS + " 1");
        appendCpclLine(builder, "PAGE-WIDTH " + LABEL_WIDTH_DOTS);
        appendCpclLine(builder, "TEXT 4 0 60 60 CATHODE DEMO K319 TEST");
        appendCpclLine(builder, "TEXT 4 0 60 120 " + LABEL_WIDTH_MM + "mm x " + LABEL_HEIGHT_MM + "mm");
        appendCpclLine(builder, "TEXT 4 0 60 180 " + K319_TEST_QR_VALUE);
        appendCpclLine(builder, "TEXT 4 0 60 240 " + timestamp);
        appendCpclLine(builder, "B QR 80 360 M 2 U 6");
        appendCpclLine(builder, "MA," + K319_TEST_QR_VALUE);
        appendCpclLine(builder, "ENDQR");
        appendCpclLine(builder, "BARCODE 128 1 1 90 60 650 " + K319_TEST_BARCODE_VALUE);
        appendCpclLine(builder, "TEXT 4 0 60 770 " + K319_TEST_BARCODE_VALUE);
        appendCpclLine(builder, "TEXT 4 0 60 860 TEST ONLY");
        appendCpclLine(builder, "TEXT 4 0 60 920 NOT INVENTORY");
        appendCpclLine(builder, "FORM");
        appendCpclLine(builder, "PRINT");
        return builder.toString();
    }

    private void confirmPrintK319BusinessTestLabel() {
        if (lastHorizontalLabelPreviewData == null || horizontalLabelPreviewCard == null || horizontalLabelPreviewCard.getVisibility() != View.VISIBLE) {
            showBusinessTestLabelPrintStatus("业务测试打印：请先查询并命中内部二维码台账。", false);
            showBusinessTestLabelPrintError("最近测试打印错误：未命中台账，不允许测试打印业务标签。", false);
            return;
        }

        final LabelPreviewData data = lastHorizontalLabelPreviewData;
        AlertDialog.Builder builder = new AlertDialog.Builder(this);
        builder.setTitle(displayPhrase("确认测试打印业务标签"));
        builder.setMessage(displayPhrase(buildBusinessTestLabelConfirmationText(data)));
        builder.setPositiveButton(displayPhrase("确认测试打印"), (dialog, which) -> printK319BusinessTestLabel(data));
        builder.setNegativeButton(displayPhrase("取消"), null);
        builder.show();
    }

    private String buildBusinessTestLabelConfirmationText(LabelPreviewData data) {
        StringBuilder builder = new StringBuilder();
        builder.append("本次仅测试打印横向位图化标签，不代表入库、不修改库存、不修改二维码状态、不生成打印记录。\n\n");
        builder.append("内部二维码：").append(FieldScreenText.raw(data.qrCode)).append("\n");
        builder.append("标签类型：").append(data.labelType).append("\n");
        builder.append("名称：").append(FieldScreenText.raw(data.itemName)).append("\n");
        builder.append("批次：").append(FieldScreenText.raw(data.batchNo)).append("\n");
        builder.append("净重：").append(FieldScreenText.raw(data.weight)).append("\n\n");
        builder.append("纸面会明显显示 TEST PRINT / NOT INVENTORY / 打印不等于入库。");
        return builder.toString();
    }

    private void printK319BusinessTestLabel(final LabelPreviewData data) {
        if (data == null || TextUtils.isEmpty(data.qrCode) || "未维护".equals(data.qrCode)) {
            showBusinessTestLabelPrintStatus("业务测试打印：无法打印，内部二维码编码缺失。", false);
            showBusinessTestLabelPrintError("最近测试打印错误：缺少内部二维码编码，不写后端、不改业务状态。", false);
            return;
        }
        if (!isK319BluetoothReadyForAction()) {
            showBusinessTestLabelPrintStatus("业务测试打印：无法打印。请确认蓝牙已开启且权限满足。", false);
            showBusinessTestLabelPrintError("最近测试打印错误：蓝牙未就绪。测试打印不影响库存、手册余额或二维码状态。", false);
            return;
        }
        if (!isActiveK319Connection()) {
            showBusinessTestLabelPrintStatus("业务测试打印：请先到 K319 蓝牙连接测试页连接打印机。", false);
            showBusinessTestLabelPrintError("最近测试打印错误：未连接 K319。不会自动连接，不写后端、不改库存或二维码状态。", false);
            return;
        }
        BluetoothDevice connectedDevice = k319Client.getConnectedDevice();
        if (connectedDevice != null && !isLikelyK319(connectedDevice)) {
            showBusinessTestLabelPrintStatus("业务测试打印：设备名称无法确认是 K319。", false);
            showBusinessTestLabelPrintError("最近测试打印错误：请人工核对已连接设备后再测试打印。", false);
            return;
        }
        if (k319Printing) {
            showBusinessTestLabelPrintStatus("业务测试打印：正在发送上一条打印指令，请稍候。", null);
            return;
        }
        if (formalPrintInProgress) {
            showBusinessTestLabelPrintStatus("业务测试打印：正式打印处理中，请勿交叉测试打印。", null);
            return;
        }

        k319Printing = true;
        showBusinessTestLabelPrintStatus("业务测试打印：正在发送横向位图化业务测试标签指令...", null);
        showBusinessTestLabelPrintError("最近测试打印错误：无。正在通过经典蓝牙 SPP 分块写入图片 CPCL 指令。", null);
        updateK319Buttons();

        runInBackground(new Runnable() {
            @Override
            public void run() {
                try {
                    byte[] payload = buildK319BusinessTestLabelBitmapCpcl(data);
                    k319Client.writeChunked(payload, K319_BITMAP_WRITE_CHUNK_SIZE, K319_BITMAP_WRITE_DELAY_MS);
                    postK319BusinessTestLabelPrintResult("", true);
                } catch (IOException error) {
                    postK319BusinessTestLabelPrintResult(readableK319PrintError(error), false);
                } catch (SecurityException error) {
                    postK319BusinessTestLabelPrintResult("没有蓝牙权限或系统拒绝写入打印机。测试打印不影响业务数据。", false);
                } catch (RuntimeException error) {
                    postK319BusinessTestLabelPrintResult("生成或编码打印指令失败：" + error.getMessage() + "。测试打印不影响业务数据。", false);
                }
            }
        });
    }

    private void postK319BusinessTestLabelPrintResult(final String errorMessage, final boolean success) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                k319Printing = false;
                if (success) {
                    showBusinessTestLabelPrintStatus("业务测试打印：横向位图化指令已发送。请检查 K319 是否实际出纸，并核对 TEST PRINT / NOT INVENTORY。", true);
                    showBusinessTestLabelPrintError("最近测试打印错误：无。测试打印不代表正式业务打印，不写后端、不改库存或二维码状态。", true);
                } else {
                    showBusinessTestLabelPrintStatus("业务测试打印：发送失败，仅影响本次测试，不影响库存、手册余额或二维码状态。", false);
                    showBusinessTestLabelPrintError("最近测试打印错误：" + errorMessage, false);
                    if (!isK319ClientConnected()) {
                        showK319ConnectionStatus("连接状态：已断开。打印写入失败后连接已释放。", false);
                    }
                }
                updateK319Buttons();
            }
        });
    }

    private void confirmPrintK319FormalLabel() {
        if (!ensureFormalLabelPrintPreconditions(true)) {
            return;
        }

        final LabelPreviewData data = lastHorizontalLabelPreviewData;
        AlertDialog.Builder builder = new AlertDialog.Builder(this);
        builder.setTitle(getString(R.string.k319_formal_confirm_title));
        builder.setMessage(getString(R.string.k319_formal_confirm_message) + "\n\n" + displayPhrase(buildFormalLabelPrintSummary(data)));
        builder.setPositiveButton(getString(R.string.k319_formal_confirm_positive), (dialog, which) -> startFormalLabelPrint(data));
        builder.setNegativeButton(displayPhrase("取消"), null);
        builder.show();
    }

    private String buildFormalLabelPrintSummary(LabelPreviewData data) {
        if (data == null) return "";
        StringBuilder builder = new StringBuilder();
        builder.append("内部二维码：").append(FieldScreenText.raw(data.qrCode)).append("\n");
        builder.append("标签类型：").append(data.labelType).append("\n");
        builder.append("名称：").append(FieldScreenText.raw(data.itemName)).append("\n");
        builder.append("批次：").append(FieldScreenText.raw(data.batchNo)).append("\n");
        builder.append("净重：").append(FieldScreenText.raw(data.weight));
        return builder.toString();
    }

    private boolean ensureFormalLabelPrintPreconditions(boolean showMessage) {
        boolean hasPreview = lastHorizontalLabelPreviewData != null
            && horizontalLabelPreviewCard != null
            && horizontalLabelPreviewCard.getVisibility() == View.VISIBLE
            && lastMatchedItem != null;
        if (!hasPreview) {
            if (showMessage) {
                showFormalLabelPrintStatus(getString(R.string.k319_formal_no_ledger), false);
                showFormalLabelPrintError("正式打印未开始：未命中内部二维码台账。", false);
            }
            return false;
        }
        if (!isCurrentFormalPrintMaterialAllowed()) {
            if (showMessage) {
                showFormalLabelPrintStatus(getString(R.string.k319_formal_non_material_blocked), false);
                showFormalLabelPrintError("正式打印未开始：后端第一阶段仅允许 YL 原料标签。测试打印入口仍可用于现场验证。", false);
            }
            return false;
        }
        if (!hasServerBaseInput()) {
            if (showMessage) {
                showFormalLabelPrintStatus("正式打印未开始：请先在设置页配置后端服务器地址。", false);
                showFormalLabelPrintError("正式打印需要调用后端记录 API，当前未配置服务器地址。", false);
            }
            return false;
        }
        if (TextUtils.isEmpty(getValidToken())) {
            if (showMessage) {
                showFormalLabelPrintStatus("正式打印未开始：请先登录。", false);
                showFormalLabelPrintError("正式打印需要后端权限 action.labelPrint.create，不会绕过登录态。", false);
            }
            return false;
        }
        if (!isK319BluetoothReadyForAction()) {
            if (showMessage) {
                showFormalLabelPrintStatus("正式打印未开始：蓝牙未就绪。", false);
                showFormalLabelPrintError("请确认蓝牙已开启且权限满足。未调用后端，未发送打印机。", false);
            }
            return false;
        }
        if (!isActiveK319Connection()) {
            if (showMessage) {
                showFormalLabelPrintStatus(getString(R.string.k319_formal_no_k319), false);
                showFormalLabelPrintError("正式打印未开始：未连接 K319，不创建打印记录。", false);
            }
            return false;
        }
        BluetoothDevice connectedDevice = k319Client.getConnectedDevice();
        if (connectedDevice != null && !isLikelyK319(connectedDevice)) {
            if (showMessage) {
                showFormalLabelPrintStatus("正式打印未开始：设备名称无法确认是 K319。", false);
                showFormalLabelPrintError("请人工核对已连接设备后再正式打印。未调用后端，未发送打印机。", false);
            }
            return false;
        }
        if (k319Printing || formalPrintInProgress) {
            if (showMessage) {
                showFormalLabelPrintStatus(getString(R.string.k319_formal_processing), null);
                showFormalLabelPrintError("正式打印处理中：已禁用重复点击。", null);
            }
            return false;
        }
        return true;
    }

    private boolean isCurrentFormalPrintMaterialAllowed() {
        if (lastMatchedItem == null) return false;
        String objectTypeCode = optText(lastMatchedItem, "objectTypeCode");
        return FORMAL_PRINT_MATERIAL_OBJECT_TYPE_CODE.equalsIgnoreCase(objectTypeCode);
    }

    private void startFormalLabelPrint(final LabelPreviewData data) {
        if (!ensureFormalLabelPrintPreconditions(true)) {
            return;
        }

        final String serverBase = getServerBaseFromInput();
        final String token = getValidToken();
        if (TextUtils.isEmpty(serverBase) || TextUtils.isEmpty(token)) {
            showFormalLabelPrintStatus("正式打印未开始：服务器地址或登录态不可用。", false);
            showFormalLabelPrintError("请先完成服务器配置和登录。未调用后端，未发送打印机。", false);
            return;
        }

        formalPrintInProgress = true;
        currentFormalPrintRecordId = "";
        currentFormalPrintClientRequestId = generateFormalPrintClientRequestId();
        showFormalLabelPrintStatus("正式打印：正在准备打印记录...", null);
        showFormalLabelPrintError("正式打印处理中：不等于入库，不修改库存、手册余额或二维码状态。", null);
        updateK319Buttons();

        final String clientRequestId = currentFormalPrintClientRequestId;
        runInBackground(new Runnable() {
            @Override
            public void run() {
                performFormalLabelPrint(serverBase, token, data, clientRequestId);
            }
        });
    }

    private void performFormalLabelPrint(String serverBase, String token, LabelPreviewData data, String clientRequestId) {
        String recordId = "";
        String deviceSessionId = buildFormalPrintDeviceSessionId();
        boolean markPrintingSucceeded = false;
        boolean k319WriteSucceeded = false;
        try {
            JSONObject preparePayload = buildFormalLabelPrintPreparePayload(data, clientRequestId, deviceSessionId);
            ApiResponse prepareResponse = postJson(appendPath(serverBase, LABEL_PRINT_RECORD_BASE_PATH + "/prepare"), preparePayload, token);
            if (!prepareResponse.success) {
                postFormalLabelPrintFinished(
                    getString(R.string.k319_formal_prepare_failed),
                    false,
                    readableFormalApiError("准备失败", prepareResponse),
                    false
                );
                return;
            }

            JSONObject preparedRecord = prepareResponse.body.optJSONObject("data");
            recordId = preparedRecord == null ? "" : preparedRecord.optString("id", "");
            if (TextUtils.isEmpty(recordId)) {
                postFormalLabelPrintFinished(
                    getString(R.string.k319_formal_prepare_failed),
                    false,
                    "正式打印准备失败：后端未返回打印记录 id，未发送打印机。",
                    false
                );
                return;
            }
            currentFormalPrintRecordId = recordId;

            ApiResponse markResponse = postJson(appendPath(serverBase, labelPrintRecordActionPath(recordId, "mark-printing")), new JSONObject(), token);
            if (!markResponse.success) {
                postFormalLabelPrintFinished(
                    getString(R.string.k319_formal_mark_failed),
                    false,
                    readableFormalApiError("标记打印中失败", markResponse),
                    false
                );
                return;
            }
            markPrintingSucceeded = true;

            try {
                k319Printing = true;
                byte[] payload = buildK319FormalLabelBitmapCpcl(data);
                k319Client.writeChunked(payload, K319_BITMAP_WRITE_CHUNK_SIZE, K319_BITMAP_WRITE_DELAY_MS);
                k319WriteSucceeded = true;
            } catch (IOException error) {
                postFormalLabelPrintFailure(serverBase, token, recordId, readableFormalK319PrintError(error));
                return;
            } catch (SecurityException error) {
                postFormalLabelPrintFailure(serverBase, token, recordId, "没有蓝牙权限或系统拒绝写入打印机。");
                return;
            } catch (RuntimeException error) {
                postFormalLabelPrintFailure(serverBase, token, recordId, "生成或编码打印指令失败：" + error.getMessage());
                return;
            }

            JSONObject completePayload = buildFormalLabelPrintDevicePayload(deviceSessionId);
            ApiResponse completeResponse = postJson(appendPath(serverBase, labelPrintRecordActionPath(recordId, "complete")), completePayload, token);
            if (completeResponse.success) {
                postFormalLabelPrintFinished(
                    getString(R.string.k319_formal_success),
                    true,
                    "正式打印记录：" + recordId + "。请现场核对纸面标签；打印不等于入库。",
                    true
                );
            } else {
                postFormalLabelPrintFinished(
                    getString(R.string.k319_formal_complete_failed),
                    false,
                    readableFormalApiError("成功回写失败", completeResponse),
                    false
                );
            }
        } catch (Exception error) {
            if (TextUtils.isEmpty(recordId)) {
                postFormalLabelPrintFinished(
                    getString(R.string.k319_formal_prepare_failed),
                    false,
                    "正式打印准备异常：" + readableError(error) + "。未发送打印机。",
                    false
                );
            } else if (!markPrintingSucceeded) {
                postFormalLabelPrintFinished(
                    getString(R.string.k319_formal_mark_failed),
                    false,
                    "正式打印状态回写异常：" + readableError(error) + "。未发送打印机。",
                    false
                );
            } else if (k319WriteSucceeded) {
                postFormalLabelPrintFinished(
                    getString(R.string.k319_formal_complete_failed),
                    false,
                    "正式打印成功回写异常：" + readableError(error) + "。请人工复核打印记录和纸面标签。",
                    false
                );
            } else {
                postFormalLabelPrintFailure(serverBase, token, recordId, "正式打印流程异常：" + readableError(error));
            }
        }
    }

    private void postFormalLabelPrintFailure(String serverBase, String token, String recordId, String failureReason) {
        try {
            JSONObject failPayload = new JSONObject();
            failPayload.put("failureReason", failureReason);
            ApiResponse failResponse = postJson(appendPath(serverBase, labelPrintRecordActionPath(recordId, "fail")), failPayload, token);
            if (failResponse.success) {
                postFormalLabelPrintFinished(
                    getString(R.string.k319_formal_failed_recorded),
                    false,
                    "失败原因：" + failureReason,
                    false
                );
            } else {
                postFormalLabelPrintFinished(
                    "正式打印失败，且失败回写失败，请人工复核。",
                    false,
                    "打印失败原因：" + failureReason + "；回写失败：" + failResponse.message,
                    false
                );
            }
        } catch (Exception failError) {
            postFormalLabelPrintFinished(
                "正式打印失败，且失败回写失败，请人工复核。",
                false,
                "打印失败原因：" + failureReason + "；回写异常：" + readableError(failError),
                false
            );
        }
    }

    private JSONObject buildFormalLabelPrintPreparePayload(LabelPreviewData data, String clientRequestId, String deviceSessionId) throws Exception {
        JSONObject payload = new JSONObject();
        String internalQrCodeId = lastMatchedItem == null ? "" : optText(lastMatchedItem, "id");
        if (!TextUtils.isEmpty(internalQrCodeId)) {
            payload.put("internalQrCodeId", internalQrCodeId);
        }
        payload.put("qrCode", data.qrCode);
        payload.put("printMode", FORMAL_PRINT_MODE_PDA);
        payload.put("printerType", FORMAL_PRINT_PRINTER_TYPE_K319);
        putConnectedK319Device(payload);
        payload.put("clientRequestId", clientRequestId);
        payload.put("deviceSessionId", deviceSessionId);
        payload.put("templateCode", FORMAL_PRINT_TEMPLATE_CODE);
        payload.put("templateVersion", FORMAL_PRINT_TEMPLATE_VERSION);
        payload.put("remark", "PDA 正式打印入口");
        return payload;
    }

    private JSONObject buildFormalLabelPrintDevicePayload(String deviceSessionId) throws Exception {
        JSONObject payload = new JSONObject();
        putConnectedK319Device(payload);
        payload.put("deviceSessionId", deviceSessionId);
        return payload;
    }

    private void putConnectedK319Device(JSONObject payload) throws Exception {
        BluetoothDevice device = k319Client.getConnectedDevice();
        if (device != null) {
            String name = safeBluetoothName(device);
            String address = safeBluetoothAddress(device);
            if (!TextUtils.isEmpty(name)) payload.put("printerDeviceName", name);
            if (!TextUtils.isEmpty(address)) payload.put("printerMacAddress", address);
        }
    }

    private String labelPrintRecordActionPath(String recordId, String action) {
        return LABEL_PRINT_RECORD_BASE_PATH + "/" + recordId + "/" + action;
    }

    private String generateFormalPrintClientRequestId() {
        SimpleDateFormat formatter = new SimpleDateFormat("yyyyMMddHHmmss", Locale.US);
        formatter.setTimeZone(TimeZone.getDefault());
        int random = (int) (Math.random() * 10000);
        return "PDA-PRINT-" + formatter.format(new Date()) + "-" + String.format(Locale.US, "%04d", random);
    }

    private String buildFormalPrintDeviceSessionId() {
        BluetoothDevice device = k319Client.getConnectedDevice();
        String address = device == null ? "" : safeBluetoothAddress(device).replace(":", "");
        if (TextUtils.isEmpty(address)) address = "UNKNOWN";
        return "PDA-K319-" + address + "-" + String.valueOf(System.currentTimeMillis());
    }

    private String readableFormalApiError(String prefix, ApiResponse response) {
        String message = response == null ? "" : response.message;
        if (TextUtils.isEmpty(message)) {
            message = "后端未返回明确原因。";
        }
        return prefix + "：" + message + "。未触发库存、手册余额、扫码确认或 PDA 作业申请。";
    }

    private String readableFormalK319PrintError(IOException error) {
        String message = readableK319ConnectError(error);
        if (TextUtils.isEmpty(message)) {
            message = "写入打印机失败，请确认 K319 仍保持连接。";
        }
        return message + " 正式打印失败仅记录打印事实，不影响库存、手册余额或二维码状态。";
    }

    private String readableError(Exception error) {
        String message = error == null ? "" : error.getMessage();
        return TextUtils.isEmpty(message) ? "未知错误" : message;
    }

    private void postFormalLabelPrintFinished(final String statusMessage, final Boolean statusSuccess, final String detailMessage, final Boolean detailSuccess) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                formalPrintInProgress = false;
                k319Printing = false;
                showFormalLabelPrintStatus(statusMessage, statusSuccess);
                showFormalLabelPrintError(detailMessage, detailSuccess);
                if (!isK319ClientConnected() && statusSuccess != null && !statusSuccess) {
                    showK319ConnectionStatus("连接状态：已断开。请重新连接 K319 后再处理。", false);
                }
                updateK319Buttons();
            }
        });
    }

    private byte[] buildK319BusinessTestLabelBitmapCpcl(LabelPreviewData data) {
        return buildK319BusinessLabelBitmapCpcl(data, false);
    }

    private byte[] buildK319FormalLabelBitmapCpcl(LabelPreviewData data) {
        return buildK319BusinessLabelBitmapCpcl(data, true);
    }

    private byte[] buildK319BusinessLabelBitmapCpcl(LabelPreviewData data, boolean isFormalPrint) {
        String qrCode = cpclAsciiText(data.qrCode, 80, "MISSING-CODE");
        Bitmap horizontalBitmap = null;
        Bitmap physicalBitmap = null;
        try {
            horizontalBitmap = renderK319BusinessLabelHorizontalBitmap(data, false, isFormalPrint);
            Matrix rotateClockwise = new Matrix();
            rotateClockwise.postRotate(90f);
            physicalBitmap = Bitmap.createBitmap(
                horizontalBitmap,
                0,
                0,
                horizontalBitmap.getWidth(),
                horizontalBitmap.getHeight(),
                rotateClockwise,
                false
            );

            StringBuilder builder = new StringBuilder(180000);
            appendCpclLine(builder, "! 0 200 200 " + LABEL_HEIGHT_DOTS + " 1");
            appendCpclLine(builder, "PAGE-WIDTH " + LABEL_WIDTH_DOTS);
            appendBitmapAsCpclEg(builder, physicalBitmap);
            appendCpclLine(builder, "B QR 100 96 M 2 U 12");
            appendCpclLine(builder, "MA," + qrCode);
            appendCpclLine(builder, "ENDQR");
            appendCpclLine(builder, "FORM");
            appendCpclLine(builder, "PRINT");
            return builder.toString().getBytes(StandardCharsets.US_ASCII);
        } finally {
            if (physicalBitmap != null && !physicalBitmap.isRecycled()) {
                physicalBitmap.recycle();
            }
            if (horizontalBitmap != null && !horizontalBitmap.isRecycled()) {
                horizontalBitmap.recycle();
            }
        }
    }

    private Bitmap renderK319BusinessTestLabelHorizontalBitmap(LabelPreviewData data, boolean includeQrPreviewPattern) {
        return renderK319BusinessLabelHorizontalBitmap(data, includeQrPreviewPattern, false);
    }

    private Bitmap renderK319BusinessLabelHorizontalBitmap(
        LabelPreviewData data,
        boolean includeQrPreviewPattern,
        boolean isFormalPrint
    ) {
        Bitmap bitmap = Bitmap.createBitmap(
            BUSINESS_LABEL_BITMAP_WIDTH_DOTS,
            BUSINESS_LABEL_BITMAP_HEIGHT_DOTS,
            Bitmap.Config.ARGB_8888
        );
        Canvas canvas = new Canvas(bitmap);
        canvas.drawColor(Color.WHITE);

        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(Color.BLACK);
        paint.setStyle(Paint.Style.FILL);

        Paint strokePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        strokePaint.setColor(Color.BLACK);
        strokePaint.setStyle(Paint.Style.STROKE);
        strokePaint.setStrokeWidth(3f);

        RectF border = new RectF(50, 50, BUSINESS_LABEL_BITMAP_WIDTH_DOTS - 50, BUSINESS_LABEL_BITMAP_HEIGHT_DOTS - 50);
        canvas.drawRect(border, strokePaint);

        RectF qrQuietArea = new RectF(72, 112, 492, 522);
        canvas.drawRect(qrQuietArea, strokePaint);
        if (includeQrPreviewPattern) {
            drawBitmapQrPreviewPattern(canvas, qrQuietArea, data.qrCode);
        }

        paint.setFakeBoldText(true);
        paint.setTextSize(22f);
        drawCenteredBitmapText(canvas, paint, "尾号：" + bitmapQrTail(data.qrCode), qrQuietArea.centerX(), 548, 390);

        float infoX = 536f;
        float infoWidth = 456f;
        paint.setTextSize(32f);
        drawBitmapText(canvas, paint, "CATHODE DEMO", infoX, 106, infoWidth);

        paint.setFakeBoldText(true);
        paint.setTextSize(34f);
        drawBitmapText(canvas, paint, bitmapText(data.labelType, "原料标签"), infoX, 158, 178);
        paint.setTextSize(28f);
        drawBitmapText(canvas, paint, isFormalPrint ? paperText(R.string.k319_formal_paper_status) : "测试打印", infoX + 190, 158, 126);

        String[] codeLines = bitmapQrCodeLines(data.qrCode);
        paint.setFakeBoldText(true);
        paint.setTextSize(28f);
        drawBitmapText(canvas, paint, "编码：" + codeLines[0], infoX, 206, infoWidth);
        if (!TextUtils.isEmpty(codeLines[1])) {
            drawBitmapText(canvas, paint, "　　　" + codeLines[1], infoX, 242, infoWidth);
        }

        paint.setFakeBoldText(false);
        paint.setTextSize(28f);
        drawBitmapText(canvas, paint, "类型：" + bitmapObjectTypeForPrint(data), infoX, 284, infoWidth);
        drawBitmapWrappedField(canvas, paint, "名称", bitmapNameForPrint(data.itemName), infoX, 324, 34, infoWidth, 2);
        drawBitmapText(canvas, paint, "批次：" + bitmapText(data.batchNo, "未维护"), infoX, 400, infoWidth);
        drawBitmapText(canvas, paint, "净重：" + bitmapText(data.weight, "未维护"), infoX, 438, infoWidth);
        drawBitmapText(canvas, paint, "手册：" + bitmapText(data.manual, "未维护"), infoX, 476, infoWidth);
        drawBitmapText(canvas, paint, "库位：" + bitmapLocationForPrint(data.location), infoX, 514, infoWidth);

        paint.setFakeBoldText(true);
        paint.setTextSize(24f);
        if (isFormalPrint) {
            drawBitmapText(canvas, paint, paperText(R.string.k319_formal_paper_boundary), infoX, 548, infoWidth);
        } else {
            drawBitmapText(canvas, paint, "测试打印 / 非正式标签", infoX, 548, 238);
            drawBitmapText(canvas, paint, "打印不等于入库", infoX + 260, 548, 182);
        }
        paint.setFakeBoldText(false);
        return bitmap;
    }

    private void appendBitmapAsCpclEg(StringBuilder builder, Bitmap bitmap) {
        int width = bitmap.getWidth();
        int height = bitmap.getHeight();
        int bytesPerRow = (width + 7) / 8;
        int[] pixels = new int[width];
        for (int startY = 0; startY < height; startY += K319_BITMAP_EG_SLICE_HEIGHT) {
            int sliceHeight = Math.min(K319_BITMAP_EG_SLICE_HEIGHT, height - startY);
            StringBuilder hex = new StringBuilder(bytesPerRow * sliceHeight * 2);
            for (int y = startY; y < startY + sliceHeight; y += 1) {
                bitmap.getPixels(pixels, 0, width, 0, y, width, 1);
                for (int byteIndex = 0; byteIndex < bytesPerRow; byteIndex += 1) {
                    int value = 0;
                    for (int bit = 0; bit < 8; bit += 1) {
                        int x = byteIndex * 8 + bit;
                        if (x < width && isBitmapPixelBlack(pixels[x])) {
                            value |= 0x80 >> bit;
                        }
                    }
                    appendHexByte(hex, value);
                }
            }
            appendCpclLine(builder, "EG " + bytesPerRow + " " + sliceHeight + " 0 " + startY + " " + hex);
        }
    }

    private boolean isBitmapPixelBlack(int color) {
        int alpha = Color.alpha(color);
        if (alpha < 128) return false;
        int red = Color.red(color);
        int green = Color.green(color);
        int blue = Color.blue(color);
        int luminance = (red * 299 + green * 587 + blue * 114) / 1000;
        return luminance < 220;
    }

    private void appendHexByte(StringBuilder builder, int value) {
        builder.append(HEX_DIGITS[(value >> 4) & 0x0F]);
        builder.append(HEX_DIGITS[value & 0x0F]);
    }

    private void drawBitmapQrPreviewPattern(Canvas canvas, RectF outerArea, String code) {
        Paint blackPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        blackPaint.setColor(Color.BLACK);
        blackPaint.setStyle(Paint.Style.FILL);
        Paint whitePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        whitePaint.setColor(Color.WHITE);
        whitePaint.setStyle(Paint.Style.FILL);

        RectF qrArea = new RectF(
            outerArea.left + 30,
            outerArea.top + 30,
            outerArea.right - 30,
            outerArea.bottom - 30
        );
        canvas.drawRect(qrArea, whitePaint);

        int modules = 33;
        float moduleSize = Math.min(qrArea.width(), qrArea.height()) / modules;
        float left = qrArea.left + (qrArea.width() - modules * moduleSize) / 2f;
        float top = qrArea.top + (qrArea.height() - modules * moduleSize) / 2f;
        drawBitmapQrFinder(canvas, blackPaint, whitePaint, left, top, moduleSize);
        drawBitmapQrFinder(canvas, blackPaint, whitePaint, left + (modules - 7) * moduleSize, top, moduleSize);
        drawBitmapQrFinder(canvas, blackPaint, whitePaint, left, top + (modules - 7) * moduleSize, moduleSize);

        int seed = TextUtils.isEmpty(code) ? 0 : code.hashCode();
        for (int y = 0; y < modules; y += 1) {
            for (int x = 0; x < modules; x += 1) {
                if (isBitmapQrFinderArea(x, y, modules)) continue;
                int mixed = seed ^ (x * 1103515245) ^ (y * 12345) ^ ((x + y) * 97);
                boolean filled = ((mixed >>> ((x + y) % 16)) & 1) == 1 || (x + y) % 9 == 0;
                if (!filled) continue;
                canvas.drawRect(
                    left + x * moduleSize,
                    top + y * moduleSize,
                    left + (x + 1) * moduleSize,
                    top + (y + 1) * moduleSize,
                    blackPaint
                );
            }
        }
    }

    private void drawBitmapQrFinder(Canvas canvas, Paint blackPaint, Paint whitePaint, float left, float top, float moduleSize) {
        canvas.drawRect(left, top, left + 7 * moduleSize, top + 7 * moduleSize, blackPaint);
        canvas.drawRect(left + moduleSize, top + moduleSize, left + 6 * moduleSize, top + 6 * moduleSize, whitePaint);
        canvas.drawRect(left + 2 * moduleSize, top + 2 * moduleSize, left + 5 * moduleSize, top + 5 * moduleSize, blackPaint);
    }

    private boolean isBitmapQrFinderArea(int x, int y, int moduleCount) {
        return x < 8 && y < 8
            || x >= moduleCount - 8 && y < 8
            || x < 8 && y >= moduleCount - 8;
    }

    private void drawBitmapText(Canvas canvas, Paint paint, String value, float x, float baseline, float maxWidth) {
        canvas.drawText(fitBitmapText(paint, bitmapText(value, "未维护"), maxWidth), x, baseline, paint);
    }

    private void drawBitmapWrappedField(
        Canvas canvas,
        Paint paint,
        String label,
        String value,
        float x,
        float firstBaseline,
        float lineHeight,
        float maxWidth,
        int maxLines
    ) {
        String remaining = bitmapText(value, "未维护");
        String firstPrefix = bitmapText(label, "字段") + "：";
        String continuationPrefix = "　　　";
        int lineCount = Math.max(1, maxLines);
        for (int line = 0; line < lineCount; line += 1) {
            String prefix = line == 0 ? firstPrefix : continuationPrefix;
            float contentWidth = Math.max(8f, maxWidth - paint.measureText(prefix));
            float baseline = firstBaseline + line * lineHeight;
            boolean lastLine = line == lineCount - 1;
            if (paint.measureText(remaining) <= contentWidth) {
                canvas.drawText(prefix + remaining, x, baseline, paint);
                return;
            }
            if (lastLine) {
                canvas.drawText(prefix + fitBitmapTextWithSuffix(paint, remaining, contentWidth, "…"), x, baseline, paint);
                return;
            }
            int end = findBitmapTextBreakIndex(paint, remaining, contentWidth);
            if (end <= 0) {
                canvas.drawText(prefix + fitBitmapTextWithSuffix(paint, remaining, contentWidth, "…"), x, baseline, paint);
                return;
            }
            String lineText = remaining.substring(0, end).trim();
            canvas.drawText(prefix + lineText, x, baseline, paint);
            remaining = remaining.substring(end).trim();
            if (TextUtils.isEmpty(remaining)) return;
        }
    }

    private void drawCenteredBitmapText(Canvas canvas, Paint paint, String value, float centerX, float baseline, float maxWidth) {
        String text = fitBitmapText(paint, bitmapText(value, "未维护"), maxWidth);
        canvas.drawText(text, centerX - paint.measureText(text) / 2f, baseline, paint);
    }

    private String fitBitmapText(Paint paint, String value, float maxWidth) {
        String text = bitmapText(value, "未维护");
        if (paint.measureText(text) <= maxWidth) return text;
        String suffix = "...";
        int end = text.length();
        while (end > 1 && paint.measureText(text.substring(0, end) + suffix) > maxWidth) {
            end -= 1;
        }
        if (end <= 1) return suffix;
        return text.substring(0, end) + suffix;
    }

    private String fitBitmapTextWithSuffix(Paint paint, String value, float maxWidth, String suffix) {
        String text = bitmapText(value, "未维护");
        String safeSuffix = TextUtils.isEmpty(suffix) ? "…" : suffix;
        if (paint.measureText(text) <= maxWidth) return text;
        int end = text.length();
        while (end > 1 && paint.measureText(text.substring(0, end) + safeSuffix) > maxWidth) {
            end -= 1;
        }
        if (end <= 1) return safeSuffix;
        return text.substring(0, end).trim() + safeSuffix;
    }

    private int findBitmapTextBreakIndex(Paint paint, String text, float maxWidth) {
        if (TextUtils.isEmpty(text)) return 0;
        int safeIndex = 0;
        int preferredIndex = -1;
        for (int index = 1; index <= text.length(); index += 1) {
            if (paint.measureText(text.substring(0, index)) > maxWidth) break;
            safeIndex = index;
            char current = text.charAt(index - 1);
            if (Character.isWhitespace(current) || current == '-' || current == '/' || current == '_') {
                preferredIndex = index;
            }
        }
        if (safeIndex <= 0) return 0;
        if (preferredIndex > 0 && safeIndex - preferredIndex <= 6) return preferredIndex;
        return safeIndex;
    }

    private String bitmapText(String value, String fallback) {
        String text = TextUtils.isEmpty(value) ? "" : value;
        text = text.replace('\r', ' ').replace('\n', ' ').replace('\t', ' ');
        text = text.replaceAll("\\s+", " ").trim();
        if (TextUtils.isEmpty(text)) return fallback;
        return text;
    }

    private String bitmapObjectTypeForPrint(LabelPreviewData data) {
        if (data == null) return "未维护";
        String labelType = bitmapText(data.labelType, "");
        String objectType = bitmapText(data.objectType, "");
        String combined = (labelType + " " + objectType).toUpperCase(Locale.US);
        if (combined.contains("YL") || combined.contains("RAW") || labelType.contains("原料") || objectType.contains("原料")) return "原料";
        if (combined.contains("QQT") || labelType.contains("前驱体") || labelType.contains("中间品") || objectType.contains("前驱体") || objectType.contains("中间品")) return "前驱体 / 中间品";
        if (combined.contains("CP") || labelType.contains("成品") || objectType.contains("成品")) return "成品";
        return bitmapText(objectType, "未维护");
    }

    private String bitmapNameForPrint(String value) {
        String text = bitmapText(value, "未维护");
        String upper = text.toUpperCase(Locale.US);
        if (upper.contains("LITHIUM HYDROXIDE")) return "氢氧化锂";
        if (upper.contains("NICKEL SULFATE")) return "硫酸镍";
        if (upper.contains("COBALT SULFATE")) return "硫酸钴";
        return text;
    }

    private String bitmapLocationForPrint(String value) {
        String text = bitmapText(value, "未维护");
        String upper = text.toUpperCase(Locale.US);
        if (upper.equals("RAW-WH") || upper.equals("RAW WAREHOUSE")) return "原料仓";
        return text;
    }

    private String[] bitmapQrCodeLines(String value) {
        String text = bitmapText(value, "未维护");
        int splitIndex = cpclNthIndexOf(text, '-', 3);
        if (splitIndex > 0 && splitIndex < text.length() - 1) {
            return new String[] { text.substring(0, splitIndex + 1), text.substring(splitIndex + 1) };
        }
        if (text.length() <= 20) {
            return new String[] { text, "" };
        }
        return new String[] { text.substring(0, 20), text.substring(20) };
    }

    private String bitmapQrTail(String value) {
        String text = bitmapText(value, "未维护");
        int start = Math.max(0, text.length() - 12);
        return text.substring(start);
    }

    private String[] cpclQrCodeLines(String value) {
        String text = cpclAsciiText(value, 80, "MISSING-CODE");
        int splitIndex = cpclNthIndexOf(text, '-', 3);
        if (splitIndex > 0 && splitIndex < text.length() - 1) {
            return new String[] {
                cpclLimitAsciiLine(text.substring(0, splitIndex + 1), 18),
                cpclLimitAsciiLine(text.substring(splitIndex + 1), 18)
            };
        }
        if (text.length() <= 18) {
            return new String[] { text, "" };
        }
        return new String[] {
            cpclLimitAsciiLine(text.substring(0, Math.min(18, text.length())), 18),
            cpclLimitAsciiLine(text.substring(Math.min(18, text.length())), 18)
        };
    }

    private int cpclNthIndexOf(String text, char target, int nth) {
        if (TextUtils.isEmpty(text) || nth <= 0) return -1;
        int count = 0;
        for (int index = 0; index < text.length(); index += 1) {
            if (text.charAt(index) == target) {
                count += 1;
                if (count == nth) return index;
            }
        }
        return -1;
    }

    private String cpclQrTail(String value) {
        String text = cpclAsciiText(value, 80, "MISSING-CODE");
        int start = Math.max(0, text.length() - 12);
        return text.substring(start);
    }

    private String cpclLimitAsciiLine(String value, int limit) {
        if (TextUtils.isEmpty(value)) return "";
        if (value.length() > limit) {
            return value.substring(0, Math.max(0, limit - 3)) + "...";
        }
        return value;
    }

    private String cpclAsciiText(String value, int limit, String fallback) {
        String text = TextUtils.isEmpty(value) ? "" : downgradeCpclBusinessText(value);
        text = text.replace('\r', ' ').replace('\n', ' ').replace('\t', ' ');
        StringBuilder cleaned = new StringBuilder();
        for (int index = 0; index < text.length(); index += 1) {
            char character = text.charAt(index);
            if (character >= 32 && character <= 126) {
                cleaned.append(character);
            }
        }
        String result = cleaned.toString().replaceAll("\\s+", " ").trim();
        if (TextUtils.isEmpty(result)) result = fallback;
        if (result.length() > limit) {
            return result.substring(0, Math.max(0, limit - 3)) + "...";
        }
        return result;
    }

    private String downgradeCpclBusinessText(String value) {
        if (TextUtils.isEmpty(value)) return "";
        String result = value;
        result = result.replace("氢氧化锂", "LITHIUM HYDROXIDE");
        result = result.replace("硫酸镍", "NICKEL SULFATE");
        result = result.replace("硫酸钴", "COBALT SULFATE");
        result = result.replace("原料仓", "RAW-WH");
        result = result.replace("成品仓", "FG-WH");
        result = result.replace("原料标签", "RAW MATERIAL");
        result = result.replace("前驱体 / 中间品标签", "PRECURSOR");
        result = result.replace("前驱体", "PRECURSOR");
        result = result.replace("中间品", "INTERMEDIATE");
        result = result.replace("成品标签", "FINISHED GOODS");
        result = result.replace("内部二维码标签", "INTERNAL QR");
        result = result.replace("原料", "RAW");
        result = result.replace("成品", "FG");
        result = result.replace("未维护", "SEE SYSTEM");
        return result;
    }

    private void appendCpclLine(StringBuilder builder, String line) {
        builder.append(line).append("\r\n");
    }

    private boolean isK319BluetoothReadyForAction() {
        if (bluetoothAdapter == null) {
            bluetoothAdapter = BluetoothAdapter.getDefaultAdapter();
        }
        if (bluetoothAdapter == null) return false;
        if (!hasPermission(Manifest.permission.BLUETOOTH) || !hasPermission(Manifest.permission.BLUETOOTH_ADMIN)) {
            return false;
        }
        try {
            return bluetoothAdapter.isEnabled();
        } catch (SecurityException error) {
            return false;
        }
    }

    private String readableK319PrintError(IOException error) {
        String message = readableK319ConnectError(error);
        if (TextUtils.isEmpty(message)) {
            message = "写入打印机失败，请确认 K319 仍保持连接。";
        }
        return message + " 测试标签打印失败仅影响本次设备测试，不影响库存、手册余额或二维码状态。";
    }

    private void updateK319SelectedDeviceText() {
        if (k319SelectedDeviceText == null) return;
        if (selectedK319Device == null) {
            k319SelectedDeviceText.setText("已选设备：未选择。请刷新已配对设备并手动选择 K319。");
            k319SelectedDeviceText.setTextColor(COLOR_TEXT_SECONDARY);
            return;
        }
        StringBuilder builder = new StringBuilder();
        builder.append("已选设备：").append(FieldScreenText.raw(safeBluetoothName(selectedK319Device))).append("\n");
        builder.append("设备地址：").append(FieldScreenText.raw(safeBluetoothAddress(selectedK319Device))).append("\n");
        if (!isLikelyK319(selectedK319Device)) {
            builder.append("提示：设备名称无法确认是 K319，请人工核对后再连接。");
            k319SelectedDeviceText.setTextColor(COLOR_DANGER);
        } else {
            builder.append("提示：设备名称疑似 K319。当前仅用于连接、固定测试标签和业务测试标签，不写业务数据。");
            k319SelectedDeviceText.setTextColor(COLOR_TEXT_SECONDARY);
        }
        k319SelectedDeviceText.setText(builder.toString());
    }

    private void updateK319Buttons() {
        boolean connected = isK319ClientConnected();
        boolean selectedConnected = selectedK319Device != null && k319Client.isConnectedTo(selectedK319Device);
        boolean bluetoothReady = isK319BluetoothReadyForAction();
        boolean canInteract = !k319Connecting && !k319Printing && !formalPrintInProgress;
        if (refreshK319PairedDevicesButton != null) refreshK319PairedDevicesButton.setEnabled(canInteract && !connected);
        if (k319DeviceSpinner != null) k319DeviceSpinner.setEnabled(canInteract && !connected && !k319PairedDevices.isEmpty());
        if (connectK319Button != null) connectK319Button.setEnabled(canInteract && !connected && selectedK319Device != null);
        if (disconnectK319Button != null) disconnectK319Button.setEnabled(canInteract && connected);
        if (printK319FixedLabelButton != null) {
            printK319FixedLabelButton.setEnabled(canInteract && bluetoothReady && selectedConnected && selectedK319Device != null && isLikelyK319(selectedK319Device));
        }
        updateBusinessTestLabelPrintButton();
    }

    private boolean isK319ClientConnected() {
        return k319Client.isConnected();
    }

    private boolean isActiveK319Connection() {
        BluetoothDevice device = k319Client.getConnectedDevice();
        return isK319ClientConnected() && device != null && isLikelyK319(device);
    }

    private void showK319ConnectionStatus(String message, Boolean success) {
        setK319StatusText(k319ConnectionStatusText, message, success);
    }

    private void showK319RecentError(String message, Boolean success) {
        setK319StatusText(k319RecentErrorText, message, success);
    }

    private void showK319PrintStatus(String message, Boolean success) {
        setK319StatusText(k319PrintStatusText, message, success);
    }

    private void showK319PrintError(String message, Boolean success) {
        setK319StatusText(k319PrintErrorText, message, success);
    }

    private void showBusinessTestLabelPrintStatus(String message, Boolean success) {
        setK319StatusText(businessTestLabelPrintStatusText, message, success);
    }

    private void showBusinessTestLabelPrintError(String message, Boolean success) {
        setK319StatusText(businessTestLabelPrintErrorText, message, success);
    }

    private void showFormalLabelPrintStatus(String message, Boolean success) {
        setK319StatusText(formalLabelPrintStatusText, message, success);
    }

    private void showFormalLabelPrintError(String message, Boolean success) {
        setK319StatusText(formalLabelPrintErrorText, message, success);
    }

    private void clearFormalLabelPrintLocalState() {
        if (!formalPrintInProgress) {
            currentFormalPrintRecordId = "";
            currentFormalPrintClientRequestId = "";
        }
        showFormalLabelPrintStatus("正式打印：待命中 YL 原料台账。", null);
        showFormalLabelPrintError("正式打印提示：不会自动创建打印记录，不影响库存、手册余额或二维码状态。", null);
    }

    private void updateBusinessTestLabelPrintButton() {
        boolean hasPreview = lastHorizontalLabelPreviewData != null
            && horizontalLabelPreviewCard != null
            && horizontalLabelPreviewCard.getVisibility() == View.VISIBLE;
        boolean activeK319 = isActiveK319Connection();
        boolean canInteract = !k319Connecting && !k319Printing && !formalPrintInProgress;
        if (connectK319FromLabelButton != null) {
            boolean hasSavedK319 = prefs != null && !TextUtils.isEmpty(prefs.getString(KEY_LAST_K319_DEVICE_ADDRESS, ""));
            connectK319FromLabelButton.setVisibility(hasPreview ? View.VISIBLE : View.GONE);
            connectK319FromLabelButton.setText(activeK319
                ? "打印机已连接"
                : getString(hasSavedK319 ? R.string.k319_reconnect_printer_from_label : R.string.k319_connect_printer_from_label));
            connectK319FromLabelButton.setEnabled(hasPreview && canInteract && !activeK319);
        }
        if (printK319BusinessTestLabelButton != null) {
            printK319BusinessTestLabelButton.setEnabled(hasPreview && activeK319 && canInteract);
        }
        if (printK319FormalLabelButton != null) {
            boolean hasServer = hasServerBaseInput();
            boolean hasToken = prefs != null && !TextUtils.isEmpty(prefs.getString(KEY_TOKEN, ""));
            boolean allowed = prefs != null && prefs.getBoolean(KEY_CAN_PRINT, false);
            printK319FormalLabelButton.setVisibility(hasPreview && hasToken && allowed ? View.VISIBLE : View.GONE);
            printK319FormalLabelButton.setEnabled(hasPreview && activeK319 && canInteract && hasServer && hasToken && allowed && isCurrentFormalPrintMaterialAllowed());
        }
    }

    private void setK319StatusText(TextView view, String message, Boolean success) {
        if (view == null) return;
        view.setText(message);
        view.setTextColor(colorForStatus(success));
    }

    private boolean hasPermission(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean isLikelyK319(BluetoothDevice device) {
        String name = safeBluetoothName(device).toLowerCase(Locale.US);
        return name.contains("k319");
    }

    private String bluetoothDeviceLabel(BluetoothDevice device) {
        return safeBluetoothName(device) + " / " + safeBluetoothAddress(device);
    }

    private String safeBluetoothName(BluetoothDevice device) {
        if (device == null) return "未选择";
        try {
            String name = device.getName();
            return TextUtils.isEmpty(name) ? "未命名设备" : name;
        } catch (SecurityException error) {
            return "无权限读取名称";
        }
    }

    private String safeBluetoothAddress(BluetoothDevice device) {
        if (device == null) return "-";
        try {
            String address = device.getAddress();
            return TextUtils.isEmpty(address) ? "无地址" : address;
        } catch (SecurityException error) {
            return "无权限读取地址";
        }
    }

    private String readableK319ConnectError(IOException error) {
        String message = error == null ? "" : error.getMessage();
        if (TextUtils.isEmpty(message)) {
            return "连接失败，请确认设备已配对、距离较近且没有被其他设备占用。";
        }
        if (message.contains("连接超时") || message.toLowerCase(Locale.US).contains("timed out")) {
            return "连接超时，请确认 K319 已开机、已配对且未被其他设备占用。";
        }
        if (message.contains("read failed") || message.contains("Connection refused")) {
            return "设备拒绝连接，请确认选择的是 K319 且打印机未被其他终端连接。";
        }
        if (message.contains("socket closed")) {
            return "连接中断或 socket 已关闭，请重新连接。";
        }
        return message;
    }

    private void updateScenarioPresentation() {
        if (scenarioTitleText == null || scenarioDescriptionText == null) return;
        scenarioTitleText.setText(sceneLabel(selectedActionCode));
        String nextStep = canRegister() && isWorkRequestAction(selectedActionCode)
            ? "\n先核对标签，再保存扫码记录或填写作业申请。"
            : "\n扫描标签或输入编号即可查看记录。";
        scenarioDescriptionText.setText(sceneDescription(selectedActionCode) + nextStep);
        updateWorkRequestPresentation();
    }

    private boolean isWorkRequestAction(String actionCode) {
        return !TextUtils.isEmpty(actionCode) && !"query".equals(actionCode);
    }

    private void updateWorkRequestPresentation() {
        boolean workRequestAction = isWorkRequestAction(selectedActionCode);
        updateWorkUnitDefaultForScene();
        updateWorkRequestLocationOptions();
        if (workRequestCard != null) {
            workRequestCard.setVisibility(workRequestAction ? View.VISIBLE : View.GONE);
        }
        if (workRequestHintText != null) {
            workRequestHintText.setText(workRequestAction
                ? buildWorkRequestSceneHint(selectedActionCode)
                : "查询动作不创建作业申请，请仅保留扫码流水。");
        }
        if (workRequestStatusText != null && !workRequestAction) {
            workRequestStatusText.setText("作业申请：查询场景不创建作业申请。");
            workRequestStatusText.setTextColor(COLOR_TEXT_SECONDARY);
        } else if (workRequestStatusText != null && workRequestAction) {
            workRequestStatusText.setText("作业申请：填写现场信息后可提交待审核申请，当前不会改库存。");
            workRequestStatusText.setTextColor(COLOR_TEXT_SECONDARY);
        }
        updateWorkRequestButtonState();
    }

    private String buildWorkRequestSceneHint(String actionCode) {
        if ("inbound".equals(actionCode)) {
            return "填写实收数量、入库库位、到货和包装情况。提交后进入待审核，不直接入库。";
        }
        if ("outsource_issue".equals(actionCode)) {
            return "填写出库数量、出库库位、交接或承运信息。提交后进入待审核，不直接出库。";
        }
        if ("outsource_return".equals(actionCode)) {
            return "填写返还实收数量、入库库位、差异或损耗说明。提交后进入待审核，不直接入库。";
        }
        if ("production_issue".equals(actionCode)) {
            return "填写领用数量、领用地点、生产记录或班组说明。提交后进入待审核，不直接扣库存。";
        }
        if ("production_output".equals(actionCode)) {
            return "填写产出数量、暂存地点、批号或质检说明。提交后进入待审核，不直接入库。";
        }
        if ("export_outbound".equals(actionCode)) {
            return "填写出库数量、装车地点、托盘、车辆或出口批次说明。提交后进入待审核，不直接出库。";
        }
        return "填写现场数量、位置和备注。提交后进入待审核，不会立即改变库存。";
    }

    private void focusScanInput() {
        scanInput.post(new Runnable() {
            @Override
            public void run() {
                scanInput.requestFocus();
            }
        });
    }

    private void updateActionHint() {
        actionHintText.setText(
            "当前场景：" + sceneLabel(selectedActionCode) + "\n" +
            sceneDescription(selectedActionCode) + "\n" +
            "请选择现场正在办理的业务。保存扫码记录不会增减库存。"
        );
    }

    private void updateBoundaryText(JSONObject item) {
        String status = item == null ? "待查询" : readable(optText(item, "status"));
        String objectType = item == null ? "待查询" : readable(optText(item, "objectTypeCode"));
        qrBoundaryText.setText(
            "当前选择动作：" + actionLabel(selectedActionCode) + "\n" +
            "二维码状态：" + status + "；对象类型：" + objectType + "\n" +
            ((!prefs.getString(KEY_TOKEN, "").isEmpty() && !canRegister()) ? LOOKUP_ONLY + "\n" : isWorkRequestAction(selectedActionCode)
                ? "有登记权限的账号可以保存扫码记录，也可以提交作业申请。\n"
                : "这里只查询标签，也可用有登记权限的账号保存扫码记录。\n") +
            "库存收发由网页端人员核对后办理。"
        );
    }

    private String actionLabel(String actionCode) {
        return sceneLabel(actionCode);
    }

    private void clearScanInput() {
        scanInput.setText("");
        lastScanContent = "";
        lastScanAt = 0;
        lastScanAnalysis = null;
        lastLookupResult = null;
        lastMatchedItem = null;
        lastMatchedKeyword = "";
        clearLastSubmittedScanEventLink();
        lastScanText.setText("最近扫码内容：未输入");
        scanStatusText.setText("已清除二维码输入，当前标签预览已清空。");
        scanStatusText.setTextColor(COLOR_TEXT_SECONDARY);
        qrDetailText.setText("二维码详情：待查询");
        hideHorizontalLabelPreview();
        submitStatusText.setText("提交状态：待扫码。提交按钮只创建扫码流水，不生成库存流水。");
        workRequestStatusText.setText("作业申请：请先扫码或手动输入二维码。");
        workRequestStatusText.setTextColor(COLOR_TEXT_SECONDARY);
        hideSubmitResultActions();
        updateBoundaryText(null);
        updateSubmitButtonState();
        focusScanInput();
    }

    private String captureScanContent(String prefix, boolean allowShortQuery) {
        String content = scanInput.getText().toString().trim();
        scanInput.setText(content);
        if (TextUtils.isEmpty(content)) {
            showScanStatus("请先扫码或手动输入二维码编号。", false);
            return "";
        }

        long now = System.currentTimeMillis();
        boolean duplicate = content.equals(lastScanContent) && now - lastScanAt < DUPLICATE_SCAN_WINDOW_MS;
        boolean sameAsPreviousScan = content.equals(lastScanContent);
        if (!sameAsPreviousScan) {
            clearLastSubmittedScanEventLink();
        }
        lastScanContent = content;
        lastScanAt = now;
        lastLookupResult = null;
        lastMatchedItem = null;
        lastMatchedKeyword = "";
        lastScanText.setText("最近扫码内容：" + FieldScreenText.raw(content));
        hideHorizontalLabelPreview();

        StringBuilder message = new StringBuilder(prefix);
        if (content.length() < MIN_QR_LENGTH) {
            message.append("\n提示：当前内容较短，请确认是否为完整二维码。");
            if (!allowShortQuery) {
                showScanStatus(message.toString(), false);
                lastScanAnalysis = analyzeScanContent(content);
                qrDetailText.setText(buildScanAnalysisText(lastScanAnalysis, "扫码内容较短。请核对编号，再查询或保存记录。"));
                submitStatusText.setText("提交状态：已读取扫码内容。提交前请确认这只是记录现场事实。");
                updateWorkRequestPresentation();
                updateSubmitButtonState();
                return content;
            }
        }
        if (duplicate) {
            message.append("\n提示：短时间内重复读取同一二维码，请确认不是误扫。");
        }
        showScanStatus(message.toString(), duplicate ? null : true);
        ScanAnalysis analysis = analyzeScanContent(content);
        lastScanAnalysis = analysis;
        qrDetailText.setText(buildScanAnalysisText(analysis, "请核对编号，再点“查询二维码详情”查看标签记录。"));
        submitStatusText.setText("提交状态：已读取扫码内容。提交前会再次确认，不会生成库存流水。");
        updateBoundaryText(null);
        updateWorkRequestPresentation();
        updateSubmitButtonState();
        return content;
    }

    private void queryQrDetail() {
        final String qrCode = captureScanContent("准备查询二维码详情。", true);
        if (TextUtils.isEmpty(qrCode)) return;
        final ScanAnalysis analysis = analyzeScanContent(qrCode);
        lastScanAnalysis = analysis;
        lastLookupResult = null;
        lastMatchedItem = null;
        lastMatchedKeyword = "";
        hideHorizontalLabelPreview();
        updateSubmitButtonState();
        qrDetailText.setText(buildScanAnalysisText(analysis, "准备查询二维码台账..."));

        final String serverBase = getServerBaseFromInput();
        if (TextUtils.isEmpty(serverBase)) {
            showScanStatus("请先填写服务器地址。", false);
            return;
        }

        final String token = getValidToken();
        if (TextUtils.isEmpty(token)) {
            showScanStatus("请在设置中登录当前服务器。", false);
            return;
        }

        prefs.edit().putString(KEY_SERVER_BASE, serverBase).apply();
        setBusy(false, false, true);
        showScanStatus("正在查询二维码台账，候选关键词 " + analysis.queryCandidates.size() + " 个...", null);

        runInBackground(new Runnable() {
            @Override
            public void run() {
                try {
                    QrLookupResult result = lookupQrByCandidates(serverBase, token, analysis);
                    String lookupSummary = buildLookupSummary(analysis, result);
                    if (!TextUtils.isEmpty(result.errorMessage)) {
                        postQrResult("查询失败：" + result.errorMessage, false, null, buildScanAnalysisText(analysis, lookupSummary), analysis, result);
                        return;
                    }

                    if (result.matchedItem == null) {
                        postQrResult(buildNotFoundMessage(analysis), false, null, buildScanAnalysisText(analysis, lookupSummary), analysis, result);
                        return;
                    }

                    String successMessage = "查询成功。命中关键词：" + shortText(result.hitKeyword, 48) + "。请核对下方的标签详情。";
                    if (result.multipleMatches) {
                        successMessage += "\n提示：存在多个候选命中，后续建议网页端复核。";
                    }
                    postQrResult(successMessage, true, result.matchedItem, buildQrDetailText(result.matchedItem) + "\n\n" + lookupSummary, analysis, result);
                } catch (Exception error) {
                    postQrResult(
                        "连接失败。请检查电脑上的演示服务和设备上填写的地址。详情：" + toReadableNetworkError(error),
                        false,
                        null,
                        buildScanAnalysisText(analysis, "查询失败：网络连接异常。"),
                        analysis,
                        null
                    );
                }
            }
        });
    }

    private QrLookupResult lookupQrByCandidates(String serverBase, String token, ScanAnalysis analysis) throws Exception {
        QrLookupResult result = new QrLookupResult();
        for (int index = 0; index < analysis.queryCandidates.size(); index += 1) {
            String candidate = analysis.queryCandidates.get(index);
            result.attemptedKeywords.add(candidate);
            String keyword = URLEncoder.encode(candidate, "UTF-8");
            String url = appendPath(serverBase, "/api/v1/internal-qr-codes?keyword=" + keyword + "&pageSize=5");
            ApiResponse response = getJson(url, token);
            if (!response.success) {
                result.errorMessage = response.message;
                return result;
            }

            JSONObject data = response.body.optJSONObject("data");
            JSONArray items = data == null ? null : data.optJSONArray("items");
            JSONObject matched = pickBestMatch(items, candidate);
            if (matched == null) {
                continue;
            }

            result.matchedKeywords.add(candidate);
            if (result.matchedItem == null) {
                result.matchedItem = matched;
                result.hitKeyword = candidate;
                result.matchedQrCode = matched.optString("qrCode", "");
            } else if (!sameQrRecord(result.matchedItem, matched)) {
                result.multipleMatches = true;
            } else if (!candidate.equals(result.hitKeyword)) {
                result.multipleMatches = true;
            }
        }
        return result;
    }

    private JSONObject pickBestMatch(JSONArray items, String keyword) {
        if (items == null || items.length() == 0) return null;
        JSONObject first = null;
        for (int index = 0; index < items.length(); index += 1) {
            JSONObject item = items.optJSONObject(index);
            if (item == null) continue;
            if (first == null) first = item;
            if (keyword.equals(item.optString("qrCode", "")) ||
                keyword.equals(item.optString("batchNoSnapshot", "")) ||
                keyword.equals(item.optString("supplierBatchNoSnapshot", "")) ||
                keyword.equals(item.optString("supplierPackageNoSnapshot", ""))) {
                return item;
            }
        }
        return first;
    }

    private boolean sameQrRecord(JSONObject left, JSONObject right) {
        if (left == null || right == null) return false;
        String leftId = left.optString("id", "");
        String rightId = right.optString("id", "");
        if (!TextUtils.isEmpty(leftId) && leftId.equals(rightId)) return true;
        String leftCode = left.optString("qrCode", "");
        String rightCode = right.optString("qrCode", "");
        return !TextUtils.isEmpty(leftCode) && leftCode.equals(rightCode);
    }

    private ScanAnalysis analyzeScanContent(String rawContent) {
        String raw = rawContent == null ? "" : rawContent.trim();
        boolean urlLike = isUrlLike(raw);
        boolean composite = !urlLike && raw.contains(",");
        List<String> fields = new ArrayList<>();
        List<String> skippedFields = new ArrayList<>();
        LinkedHashSet<String> businessCandidates = new LinkedHashSet<>();
        LinkedHashSet<String> longCandidates = new LinkedHashSet<>();
        LinkedHashSet<String> remainingCandidates = new LinkedHashSet<>();
        LinkedHashSet<String> orderedCandidates = new LinkedHashSet<>();

        addCandidate(orderedCandidates, raw, true);
        if (composite) {
            String[] parts = raw.split(",");
            for (int index = 0; index < parts.length; index += 1) {
                String field = parts[index] == null ? "" : parts[index].trim();
                if (TextUtils.isEmpty(field)) continue;
                fields.add(field);

                if (shouldSkipShortField(field)) {
                    skippedFields.add(field);
                    continue;
                }
                if (hasBusinessHint(field)) {
                    addCandidate(businessCandidates, field, false);
                } else if (looksLikeLongBusinessValue(field)) {
                    addCandidate(longCandidates, field, false);
                } else {
                    addCandidate(remainingCandidates, field, false);
                }
            }
        }

        mergeCandidates(orderedCandidates, businessCandidates);
        mergeCandidates(orderedCandidates, longCandidates);
        mergeCandidates(orderedCandidates, remainingCandidates);

        ArrayList<String> limitedCandidates = new ArrayList<>();
        for (String candidate : orderedCandidates) {
            if (limitedCandidates.size() >= MAX_QUERY_CANDIDATES) break;
            limitedCandidates.add(candidate);
        }
        return new ScanAnalysis(raw, urlLike, composite, fields, skippedFields, limitedCandidates);
    }

    private boolean isUrlLike(String value) {
        String lower = value == null ? "" : value.trim().toLowerCase(Locale.US);
        return lower.startsWith("http://") || lower.startsWith("https://");
    }

    private boolean shouldSkipShortField(String value) {
        String normalized = removeWhitespace(value);
        return normalized.length() < MIN_QR_LENGTH && !hasBusinessHint(normalized);
    }

    private boolean hasBusinessHint(String value) {
        String upper = value == null ? "" : value.toUpperCase(Locale.US);
        return upper.contains("YL") ||
            upper.contains("QQT") ||
            upper.contains("CP") ||
            upper.contains("TP") ||
            upper.contains("BHG") ||
            upper.contains("FCP") ||
            upper.startsWith("SIM-") ||
            upper.contains("NCM-D");
    }

    private boolean looksLikeLongBusinessValue(String value) {
        String normalized = removeWhitespace(value);
        if (normalized.length() < 8) return false;
        boolean hasLetter = false;
        boolean hasDigit = false;
        for (int index = 0; index < normalized.length(); index += 1) {
            char c = normalized.charAt(index);
            if (Character.isLetter(c)) hasLetter = true;
            if (Character.isDigit(c)) hasDigit = true;
        }
        return hasDigit && (hasLetter || normalized.length() >= 10);
    }

    private void addCandidate(LinkedHashSet<String> candidates, String value, boolean keepShort) {
        String trimmed = value == null ? "" : value.trim();
        if (TextUtils.isEmpty(trimmed)) return;
        if (keepShort || !shouldSkipShortField(trimmed)) {
            candidates.add(trimmed);
        }
        String compact = removeWhitespace(trimmed);
        if (!compact.equals(trimmed) && (keepShort || !shouldSkipShortField(compact))) {
            candidates.add(compact);
        }
    }

    private void mergeCandidates(LinkedHashSet<String> target, LinkedHashSet<String> source) {
        for (String value : source) {
            target.add(value);
        }
    }

    private String removeWhitespace(String value) {
        if (value == null) return "";
        StringBuilder builder = new StringBuilder();
        for (int index = 0; index < value.length(); index += 1) {
            char c = value.charAt(index);
            if (!Character.isWhitespace(c)) builder.append(c);
        }
        return builder.toString();
    }

    private String buildScanAnalysisText(ScanAnalysis analysis, String extraSummary) {
        StringBuilder builder = new StringBuilder();
        builder.append("【扫码内容解析】\n");
        appendDetail(builder, "原始扫码内容", shortText(analysis.rawContent, DISPLAY_TEXT_LIMIT));
        if (analysis.urlLike) {
            appendDetail(builder, "识别结果", "疑似网址 / 微信二维码，不像内部业务二维码");
            builder.append("提示：这看起来不是内部业务二维码，系统可能无法匹配二维码台账。\n");
        } else if (analysis.composite) {
            appendDetail(builder, "识别结果", "复合二维码");
            builder.append("拆分字段：\n").append(buildFieldPreview(analysis.fields)).append("\n");
        } else {
            appendDetail(builder, "识别结果", "普通二维码或内部编号");
        }
        builder.append("候选查询关键词：\n").append(buildCandidatePreview(analysis.queryCandidates)).append("\n");
        if (!analysis.skippedFields.isEmpty()) {
            builder.append("已跳过过短字段：").append(joinPreview(analysis.skippedFields, MAX_DISPLAY_ITEMS)).append("\n");
        }
        if (!TextUtils.isEmpty(extraSummary)) {
            builder.append("\n").append(extraSummary);
        }
        return builder.toString();
    }

    private String buildLookupSummary(ScanAnalysis analysis, QrLookupResult result) {
        StringBuilder builder = new StringBuilder();
        builder.append("【查询过程】\n");
        appendDetail(builder, "已尝试关键词数量", String.valueOf(result.attemptedKeywords.size()));
        if (result.matchedItem != null) {
            appendDetail(builder, "命中关键词", result.hitKeyword);
            appendDetail(builder, "命中二维码", result.matchedQrCode);
            if (result.multipleMatches) {
                builder.append("提示：存在多个候选命中，后续建议网页端复核。\n");
            }
        } else {
            appendDetail(builder, "命中关键词", "未命中");
            if (analysis.composite) {
                builder.append("已识别为复合二维码，但未在内部二维码台账中匹配到记录。\n");
            } else if (analysis.urlLike) {
                builder.append("这看起来不是内部业务二维码，系统可能无法匹配二维码台账。\n");
            }
        }
        builder.append("已尝试关键词：").append(joinPreview(result.attemptedKeywords, MAX_DISPLAY_ITEMS)).append("\n");
        return builder.toString();
    }

    private String buildNotFoundMessage(ScanAnalysis analysis) {
        if (analysis.urlLike) {
            return "这看起来不是内部业务二维码，系统可能无法匹配二维码台账。";
        }
        if (analysis.composite) {
            return "已识别为复合二维码，但未在内部二维码台账中匹配到记录。请确认是否已在网页端生成二维码台账，或是否属于外部供应商 / 客户标签。";
        }
        return "未找到二维码，请核对标签或先在网页端生成二维码台账。";
    }

    private String buildFieldPreview(List<String> fields) {
        if (fields == null || fields.isEmpty()) return "未拆分出字段\n";
        StringBuilder builder = new StringBuilder();
        int count = Math.min(fields.size(), MAX_DISPLAY_ITEMS);
        for (int index = 0; index < count; index += 1) {
            builder.append(index + 1).append(". ").append(FieldScreenText.raw(shortText(fields.get(index), DISPLAY_TEXT_LIMIT))).append("\n");
        }
        if (fields.size() > count) {
            builder.append("... 其余 ").append(fields.size() - count).append(" 个字段已省略\n");
        }
        return builder.toString();
    }

    private String buildCandidatePreview(List<String> candidates) {
        if (candidates == null || candidates.isEmpty()) return "无候选关键词\n";
        StringBuilder builder = new StringBuilder();
        int count = Math.min(candidates.size(), MAX_DISPLAY_ITEMS);
        for (int index = 0; index < count; index += 1) {
            builder.append(index + 1).append(". ").append(FieldScreenText.raw(shortText(candidates.get(index), DISPLAY_TEXT_LIMIT))).append("\n");
        }
        if (candidates.size() > count) {
            builder.append("... 其余 ").append(candidates.size() - count).append(" 个候选已省略\n");
        }
        return builder.toString();
    }

    private String joinPreview(List<String> values, int limit) {
        if (values == null || values.isEmpty()) return "无";
        StringBuilder builder = new StringBuilder();
        int count = Math.min(values.size(), limit);
        for (int index = 0; index < count; index += 1) {
            if (index > 0) builder.append("，");
            builder.append(FieldScreenText.raw(shortText(values.get(index), 40)));
        }
        if (values.size() > count) {
            builder.append("，... 其余 ").append(values.size() - count).append(" 个");
        }
        return builder.toString();
    }

    private String shortText(String value, int limit) {
        if (TextUtils.isEmpty(value)) return "未返回 / 待网页端确认";
        if (value.length() <= limit) return value;
        return value.substring(0, Math.max(0, limit - 3)) + "...";
    }

    private void saveAndTestConnection() {
        final String serverBase = getServerBaseFromInput();
        if (TextUtils.isEmpty(serverBase)) {
            showConnectionStatus("请输入演示服务器地址。模拟器使用 http://10.0.2.2:3001。", false);
            return;
        }

        prefs.edit().putString(KEY_SERVER_BASE, serverBase).apply();
        serverAddressInput.setText(serverBase);
        setBusy(true, false);
        showConnectionStatus("正在测试连接...", null);

        runInBackground(new Runnable() {
            @Override
            public void run() {
                try {
                    ApiResponse response = getJson(appendPath(serverBase, "/api/health"));
                    if (!response.success) {
                        postConnectionResult("连接失败：" + response.message, false);
                        return;
                    }

                    JSONObject data = response.body.optJSONObject("data");
                    String database = data == null ? "" : data.optString("database", "");
                    String suffix = TextUtils.isEmpty(database) ? "" : "，数据库状态：" + database;
                    postConnectionResult("连接成功，可以继续登录" + suffix + "。", true);
                } catch (Exception error) {
                    postConnectionResult("连接失败：" + toReadableNetworkError(error), false);
                }
            }
        });
    }

    private void login() {
        final String serverBase = getServerBaseFromInput();
        final String email = emailInput.getText().toString().trim();
        final String password = passwordInput.getText().toString();

        if (TextUtils.isEmpty(serverBase)) {
            showLoginStatus("请先填写服务器地址。", false);
            return;
        }
        if (TextUtils.isEmpty(email) || TextUtils.isEmpty(password)) {
            showLoginStatus("请填写邮箱和密码。", false);
            return;
        }

        prefs.edit().putString(KEY_SERVER_BASE, serverBase).apply();
        serverAddressInput.setText(serverBase);
        setBusy(false, true);
        showLoginStatus("正在登录...", null);

        runInBackground(new Runnable() {
            @Override
            public void run() {
                try {
                    JSONObject payload = new JSONObject();
                    payload.put("email", email);
                    payload.put("password", password);

                    ApiResponse response = postJson(appendPath(serverBase, "/api/v1/auth/login"), payload);
                    if (!response.success) {
                        postLoginResult("登录失败：" + response.message, false);
                        return;
                    }

                    JSONObject data = response.body.optJSONObject("data");
                    if (data == null || TextUtils.isEmpty(data.optString("token", ""))) {
                        postLoginResult("登录失败：服务器没有返回 token。", false);
                        return;
                    }

                    JSONObject user = data.optJSONObject("user");
                    long now = System.currentTimeMillis();
                    long expiresInSeconds = data.optLong("expiresInSeconds", 0);
                    long expiresAt = expiresInSeconds > 0 ? now + expiresInSeconds * 1000 : 0;
                    String userName = user == null ? "" : user.optString("name", "");
                    String userEmail = user == null ? email : user.optString("email", email);

                    SharedPreferences.Editor session = prefs.edit();
                    savePermissions(session, data, serverBase);
                    session.putString(KEY_TOKEN, data.optString("token", ""))
                        .putString(KEY_TOKEN_TYPE, data.optString("tokenType", "Bearer"))
                        .putLong(KEY_EXPIRES_AT, expiresAt)
                        .putString(KEY_USER_NAME, userName)
                        .putString(KEY_USER_EMAIL, userEmail)
                        .putLong(KEY_LOGIN_TIME, now)
                        .apply();

                    postLoginResult("登录成功。", true);
                } catch (Exception error) {
                    postLoginResult("登录失败：" + toReadableNetworkError(error), false);
                }
            }
        });
    }

    private void savePermissions(SharedPreferences.Editor session, JSONObject access, String server) {
        JSONObject user = access.optJSONObject("user");
        String account = user == null ? "" : user.optString("id", "");
        session.putString(KEY_RECEIPT_BUCKET, PdaSessionAccess.receiptBucket(server, account));
        session.putString(KEY_LOGIN_SERVER, server);
        boolean canRegister = access.optBoolean("canWriteBusiness", false);
        JSONArray permissions = access.optJSONArray("actionPermissions");
        boolean canPrint = false;
        for (int i = 0; permissions != null && i < permissions.length(); i++) {
            if ("action.labelPrint.create".equals(permissions.optString(i))) canPrint = true;
        }
        session.putBoolean(KEY_CAN_REGISTER, canRegister).putBoolean(KEY_CAN_PRINT, canRegister && canPrint);
    }

    // Sessions saved by earlier releases have a token but no permissions.
    private void refreshLegacySessionPermissions() {
        String token = prefs.getString(KEY_TOKEN, "");
        String server = prefs.getString(KEY_SERVER_BASE, "");
        if (token.isEmpty() || server.isEmpty() || prefs.contains(KEY_LOGIN_SERVER)) return;
        runInBackground(() -> {
            try {
                ApiResponse response = getJson(appendPath(server, "/api/v1/auth/me"), token);
                JSONObject access = response.body.optJSONObject("data");
                if (!response.success || access == null) return;
                runOnUiThread(() -> {
                    if (isDestroyed() || !token.equals(prefs.getString(KEY_TOKEN, ""))) return;
                    SharedPreferences.Editor session = prefs.edit();
                    savePermissions(session, access, server);
                    session.apply();
                    refreshAuthState();
                });
            } catch (Exception ignored) {
                // Keep lookup available on reconnect. Relogin also refreshes permissions.
            }
        });
    }

    private boolean canRegister() {
        return !prefs.getString(KEY_TOKEN, "").isEmpty() && prefs.getBoolean(KEY_CAN_REGISTER, false);
    }

    private void logout() {
        prefs.edit()
            .remove(KEY_TOKEN)
            .remove(KEY_TOKEN_TYPE)
            .remove(KEY_LOGIN_SERVER)
            .remove(KEY_RECEIPT_BUCKET)
            .remove(KEY_CAN_REGISTER)
            .remove(KEY_CAN_PRINT)
            .remove(KEY_EXPIRES_AT)
            .remove(KEY_USER_NAME)
            .remove(KEY_LOGIN_TIME)
            .apply();
        passwordInput.setText("");
        clearScanInput();
        renderRecentSubmissions();
        showLoginStatus("已退出登录，token 已清除。", true);
        refreshAuthState();
    }

    private void refreshAuthState() {
        String token = prefs.getString(KEY_TOKEN, "");
        long expiresAt = prefs.getLong(KEY_EXPIRES_AT, 0);
        if (!TextUtils.isEmpty(token) && !PdaSessionAccess.isActive(token, expiresAt, System.currentTimeMillis())) {
            prefs.edit()
                .remove(KEY_TOKEN)
                .remove(KEY_TOKEN_TYPE)
                .remove(KEY_LOGIN_SERVER)
                .remove(KEY_RECEIPT_BUCKET)
                .remove(KEY_CAN_REGISTER)
                .remove(KEY_CAN_PRINT)
                .remove(KEY_EXPIRES_AT)
                .remove(KEY_USER_NAME)
                .remove(KEY_LOGIN_TIME)
                .apply();
            showLoginStatus("登录已过期，请重新登录。", false);
        }

        boolean loggedIn = !TextUtils.isEmpty(prefs.getString(KEY_TOKEN, ""));
        loginCard.setVisibility(loggedIn ? View.GONE : View.VISIBLE);
        logoutButton.setVisibility(loggedIn ? View.VISIBLE : View.GONE);
        updateHomeStatus(loggedIn);
        updateSubmitButtonState();
        updateBoundaryText(lastMatchedItem);
        updateBusinessTestLabelPrintButton();
    }

    private void updateHomeStatus(boolean loggedIn) {
        String serverBase = prefs.getString(KEY_SERVER_BASE, "");
        String userName = prefs.getString(KEY_USER_NAME, "");
        String userEmail = prefs.getString(KEY_USER_EMAIL, "");
        long loginTime = prefs.getLong(KEY_LOGIN_TIME, 0);
        long expiresAt = prefs.getLong(KEY_EXPIRES_AT, 0);

        String account = TextUtils.isEmpty(userName) ? userEmail : userName + " / " + userEmail;
        String serverText = TextUtils.isEmpty(serverBase) ? "未设置" : FieldScreenText.raw(serverBase);
        String loginText = loggedIn ? FieldScreenText.raw(account) : "未登录";
        String tokenText = loggedIn ? "有效至 " + formatTime(expiresAt) : "未登录";

        topServerStatusText.setText("服务器：" + serverText);
        topLoginStatusText.setText("账号：" + loginText);
        topTokenStatusText.setText("token：" + tokenText);

        StringBuilder builder = new StringBuilder();
        builder.append("当前服务器：")
            .append(serverText)
            .append("\n");
        builder.append("登录状态：").append(loggedIn ? "已登录" : "未登录").append("\n");
        builder.append("当前账号：").append(loginText).append("\n");
        builder.append("登录时间：").append(loggedIn ? formatTime(loginTime) : "-").append("\n");
        builder.append("token 到期：").append(loggedIn ? formatTime(expiresAt) : "-").append("\n");
        if (loggedIn) builder.append("\n").append(canRegister() ? REGISTER_ALLOWED : LOOKUP_ONLY);

        homeStatusText.setText(builder.toString());
    }

    private String getValidToken() {
        refreshAuthState();
        String requestedServer = getServerBaseFromInput();
        if (!PdaSessionAccess.sameServer(prefs.getString(KEY_LOGIN_SERVER, ""), requestedServer)) return "";
        return prefs.getString(KEY_TOKEN, "");
    }

    private void updateSubmitButtonState() {
        if (submitScanButton == null) return;
        boolean hasToken = !TextUtils.isEmpty(prefs.getString(KEY_TOKEN, ""));
        boolean hasServer = hasServerBaseInput();
        String content = scanInput == null ? "" : scanInput.getText().toString().trim();
        boolean hasScan = !TextUtils.isEmpty(lastScanContent) || !TextUtils.isEmpty(content);
        boolean hasAction = !TextUtils.isEmpty(selectedActionCode);
        boolean hasParsed = lastScanAnalysis != null;
        boolean lookupOnly = hasToken && !canRegister();
        submitScanButton.setVisibility(lookupOnly ? View.GONE : View.VISIBLE);
        if (lookupOnly) submitStatusText.setText(LOOKUP_ONLY);
        submitScanButton.setEnabled(canRegister() && hasServer && hasScan && hasAction && hasParsed);
        updateWorkRequestButtonState();
    }

    private void updateWorkRequestButtonState() {
        if (submitWorkRequestButton == null) return;
        boolean hasToken = !TextUtils.isEmpty(prefs.getString(KEY_TOKEN, ""));
        boolean hasServer = hasServerBaseInput();
        String content = scanInput == null ? "" : scanInput.getText().toString().trim();
        boolean hasScan = !TextUtils.isEmpty(lastScanContent) || !TextUtils.isEmpty(content);
        boolean hasParsed = lastScanAnalysis != null;
        if (workRequestCard != null) workRequestCard.setVisibility(isWorkRequestAction(selectedActionCode) && (!hasToken || canRegister()) ? View.VISIBLE : View.GONE);
        setWorkRequestSubmitButtonEnabled(canRegister() && hasServer && hasScan && hasParsed && isWorkRequestAction(selectedActionCode));
    }

    private void setWorkRequestSubmitButtonEnabled(boolean enabled) {
        if (submitWorkRequestButton == null) return;
        submitWorkRequestButton.setEnabled(enabled);
        submitWorkRequestButton.setAlpha(enabled ? 1.0f : 0.72f);
    }

    private boolean hasServerBaseInput() {
        String raw = serverAddressInput == null ? "" : serverAddressInput.getText().toString().trim();
        if (TextUtils.isEmpty(raw)) return false;
        String value = trimTrailingSlash(raw);
        return value.startsWith("http://") || value.startsWith("https://");
    }

    private void confirmSubmitScanEvent() {
        if (!canRegister()) return;
        final String rawContent = getCurrentScanContentForSubmit();
        if (TextUtils.isEmpty(rawContent)) {
            showSubmitStatus("请先扫码或手动输入二维码。", false);
            return;
        }

        if (lastScanAnalysis == null || !rawContent.equals(lastScanAnalysis.rawContent)) {
            lastScanAnalysis = analyzeScanContent(rawContent);
        }

        AlertDialog.Builder builder = new AlertDialog.Builder(this);
        builder.setTitle(displayPhrase("保存这次扫码记录？"));
        builder.setMessage(displayPhrase(buildSubmitConfirmationText(rawContent)));
        builder.setPositiveButton(displayPhrase("确认提交"), (dialog, which) -> submitScanEvent(rawContent));
        builder.setNegativeButton(displayPhrase("取消"), null);
        builder.show();
    }

    private String buildSubmitConfirmationText(String rawContent) {
        String matchedQrCode = getMatchedQrCodeForSubmit();
        boolean matched = !TextUtils.isEmpty(matchedQrCode);
        StringBuilder builder = new StringBuilder();
        builder.append("当前动作：").append(actionLabel(selectedActionCode)).append("\n\n");
        builder.append("原始扫码内容：\n").append(FieldScreenText.raw(shortText(rawContent, 180))).append("\n\n");
        builder.append("内部台账命中：").append(matched ? "已命中 " + FieldScreenText.raw(matchedQrCode) : "未命中").append("\n");
        builder.append("命中关键词：").append(TextUtils.isEmpty(lastMatchedKeyword) ? "未命中" : FieldScreenText.raw(shortText(lastMatchedKeyword, 80))).append("\n\n");
        if (!matched) {
            builder.append("系统里没有查到这个二维码。请核对编号后再保存记录。\n\n");
        }
        builder.append("提交后只创建扫码流水，不代表入库 / 出库成功。\n");
        builder.append("不会生成库存流水，不会重算手册余额，不会修改二维码状态。\n");
        builder.append("后续仍需网页端扫码确认页面人工复核。");
        return builder.toString();
    }

    private void submitScanEvent(final String rawContent) {
        final String serverBase = getServerBaseFromInput();
        if (TextUtils.isEmpty(serverBase)) {
            showSubmitStatus("请先填写服务器地址。", false);
            return;
        }

        final String token = getValidToken();
        if (TextUtils.isEmpty(token)) {
            showSubmitStatus("请在设置中登录当前服务器。", false);
            return;
        }

        final ScanAnalysis analysis = lastScanAnalysis == null ? analyzeScanContent(rawContent) : lastScanAnalysis;
        final String matchedQrCode = getMatchedQrCodeForSubmit();
        final boolean matched = !TextUtils.isEmpty(matchedQrCode);
        final String qrCodeForApi = matched ? matchedQrCode : rawContent;
        final String matchedKeyword = TextUtils.isEmpty(lastMatchedKeyword) ? "" : lastMatchedKeyword;
        final String submitTime = isoNow();
        final String bucket = receiptBucket();

        setSubmitting(true);
        showSubmitStatus("正在保存扫码记录。库存数量保持原数。", null);

        runInBackground(new Runnable() {
            @Override
            public void run() {
                try {
                    JSONObject payload = buildScanEventPayload(
                        rawContent,
                        selectedActionCode,
                        qrCodeForApi,
                        matched,
                        matchedKeyword,
                        analysis,
                        submitTime
                    );
                    ApiResponse response = postJson(appendPath(serverBase, "/api/v1/scan-events"), payload, token);
                    if (!response.success) {
                        postSubmitResult(bucket, "提交失败：" + response.message, false, null, rawContent, matchedKeyword, matched, submitTime);
                        return;
                    }

                    JSONObject event = response.body.optJSONObject("data");
                    postSubmitResult(bucket, "扫码流水已记录，但库存尚未变化。请到网页端扫码确认页面复核。", true, event, rawContent, matchedKeyword, matched, submitTime);
                } catch (Exception error) {
                    postSubmitResult(bucket,
                        "连接失败。请核对演示服务器地址和电脑上的服务状态。详情：" + toReadableNetworkError(error),
                        false,
                        null,
                        rawContent,
                        matchedKeyword,
                        matched,
                        submitTime
                    );
                }
            }
        });
    }

    private String getCurrentScanContentForSubmit() {
        String input = scanInput == null ? "" : scanInput.getText().toString().trim();
        if (!TextUtils.isEmpty(input)) return input;
        return lastScanContent == null ? "" : lastScanContent.trim();
    }

    private String getMatchedQrCodeForSubmit() {
        if (lastMatchedItem != null) {
            String qrCode = lastMatchedItem.optString("qrCode", "");
            if (!TextUtils.isEmpty(qrCode)) return qrCode;
        }
        if (lastLookupResult != null && !TextUtils.isEmpty(lastLookupResult.matchedQrCode)) {
            return lastLookupResult.matchedQrCode;
        }
        return "";
    }

    private JSONObject buildScanEventPayload(
        String rawContent,
        String actionCode,
        String qrCodeForApi,
        boolean matched,
        String matchedKeyword,
        ScanAnalysis analysis,
        String submitTime
    ) throws Exception {
        JSONObject payload = new JSONObject();
        payload.put("qrCode", qrCodeForApi);
        payload.put("actionCode", actionCode);
        payload.put("sourceModule", PDA_SOURCE_MODULE);
        payload.put("businessNode", PDA_BUSINESS_NODE);
        payload.put("location", PDA_LOCATION);
        payload.put("deviceCode", PDA_DEVICE_CODE);
        payload.put("deviceName", PDA_DEVICE_NAME);
        payload.put("appVersion", PDA_APP_VERSION);
        payload.put("scannedAt", submitTime);
        payload.put("remark", buildSubmitRemark(rawContent, qrCodeForApi, matched, matchedKeyword, analysis, submitTime));
        return payload;
    }

    private String buildSubmitRemark(
        String rawContent,
        String submittedQrCode,
        boolean matched,
        String matchedKeyword,
        ScanAnalysis analysis,
        String submitTime
    ) {
        StringBuilder builder = new StringBuilder();
        builder.append("PDA 提交；扫码成功不等于库存变化；库存动作回网页端扫码确认。");
        builder.append("\nrawScanContent=").append(rawContent);
        builder.append("\nsubmittedQrCode=").append(submittedQrCode);
        builder.append("\nmatchedInternalQrCode=").append(matched ? "yes" : "no");
        builder.append("\nmatchedKeyword=").append(TextUtils.isEmpty(matchedKeyword) ? "none" : matchedKeyword);
        builder.append("\nscanSource=").append(PDA_SCAN_SOURCE);
        builder.append("\ndeviceId=").append(PDA_DEVICE_CODE);
        builder.append("\nclientTime=").append(submitTime);
        builder.append("\nparseSummary=").append(buildParseSummary(analysis));
        return builder.toString();
    }

    private String buildParseSummary(ScanAnalysis analysis) {
        if (analysis == null) return "not-parsed";
        String type = analysis.urlLike ? "url-like" : (analysis.composite ? "composite" : "plain");
        return "type=" + type +
            "; fields=" + joinPreview(analysis.fields, 6) +
            "; candidates=" + joinPreview(analysis.queryCandidates, 6);
    }

    private void postSubmitResult(
        final String bucket,
        final String message,
        final boolean success,
        final JSONObject event,
        final String rawContent,
        final String matchedKeyword,
        final boolean matched,
        final String submitTime
    ) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                setSubmitting(false);
                if (!bucket.equals(receiptBucket())) return;
                showSubmitStatus(buildSubmitStatusText(message, success, event, rawContent, matchedKeyword, matched, submitTime), success);
                if (success && event != null) {
                    lastSubmittedScanEvent.remember(
                        event.optString("id", ""),
                        event.optString("eventCode", ""),
                        rawContent,
                        selectedActionCode
                    );
                    saveRecentSubmission(bucket, event, rawContent, matchedKeyword, matched, submitTime);
                    renderRecentSubmissions();
                    showSubmitResultActions();
                } else {
                    hideSubmitResultActions();
                }
                focusScanInput();
            }
        });
    }

    private String buildSubmitStatusText(
        String message,
        boolean success,
        JSONObject event,
        String rawContent,
        String matchedKeyword,
        boolean matched,
        String submitTime
    ) {
        if (!success || event == null) {
            return message + "\n失败时不会写入本机成功记录，也不会改库存。";
        }

        StringBuilder builder = new StringBuilder();
        builder.append(message).append("\n");
        appendDetail(builder, "扫码流水编号", event.optString("eventCode", ""));
        appendDetail(builder, "扫码动作", actionLabel(selectedActionCode));
        appendDetail(builder, "原始扫码内容", shortText(rawContent, DISPLAY_TEXT_LIMIT));
        appendDetail(builder, "命中关键词", TextUtils.isEmpty(matchedKeyword) ? "未命中" : matchedKeyword);
        appendDetail(builder, "是否命中二维码台账", matched ? "是" : "否");
        appendDetail(builder, "提交时间", submitTime);
        appendDetail(builder, "扫码结果", event.optString("resultStatus", ""));
        appendDetail(builder, "确认状态", event.optString("confirmationStatus", ""));
        builder.append("请打开网页端扫码流水页面核对新增记录；需要库存动作时，再到扫码确认页面人工复核和联动。");
        return builder.toString();
    }

    private void confirmSubmitWorkRequest() {
        if (!canRegister()) return;
        if (!isWorkRequestAction(selectedActionCode)) {
            showWorkRequestStatus("当前为查询场景，不创建作业申请。请仅保留扫码流水。", false);
            return;
        }

        final String rawContent = getCurrentScanContentForSubmit();
        if (TextUtils.isEmpty(rawContent)) {
            showWorkRequestStatus("请先扫码或手动输入二维码。", false);
            return;
        }

        if (lastScanAnalysis == null || !rawContent.equals(lastScanAnalysis.rawContent)) {
            lastScanAnalysis = analyzeScanContent(rawContent);
        }

        if (lastSubmittedScanEvent.hasSubmittedWorkRequest(rawContent, selectedActionCode)) {
            showWorkRequestStatus(
                "该扫码已存在待审核作业申请：" + lastSubmittedScanEvent.workRequestCode() + "，请到网页端处理。\n"
                    + "不会重复创建作业申请，也不会改变库存。",
                false
            );
            return;
        }

        WorkRequestDraft draft = buildWorkRequestDraft(rawContent);
        if (!TextUtils.isEmpty(draft.quantityError)) {
            showWorkRequestStatus(draft.quantityError, false);
            return;
        }

        AlertDialog.Builder builder = new AlertDialog.Builder(this);
        builder.setTitle(displayPhrase("确认提交作业申请"));
        builder.setMessage(displayPhrase(buildWorkRequestConfirmationText(draft)));
        builder.setPositiveButton(displayPhrase("确认提交"), (dialog, which) -> submitWorkRequest(draft));
        builder.setNegativeButton(displayPhrase("取消"), null);
        builder.show();
    }

    private WorkRequestDraft buildWorkRequestDraft(String rawContent) {
        WorkRequestDraft draft = new WorkRequestDraft();
        draft.rawContent = rawContent;
        draft.actionCode = selectedActionCode;
        draft.sceneLabel = actionLabel(selectedActionCode);
        draft.quantity = cleanInput(workQuantityInput);
        draft.quantityError = validateQuantityText(draft.quantity);
        draft.unit = getSelectedWorkRequestUnit();
        draft.location = getSelectedWorkRequestLocation();
        draft.remark = cleanInput(workRemarkInput);
        draft.photoEvidence = cleanInput(workPhotoEvidenceInput);
        draft.priority = getSelectedWorkRequestPriority();
        draft.submitTime = isoNow();
        draft.matchedQrCode = getMatchedQrCodeForSubmit();
        draft.matchedQrCodeId = lastMatchedItem == null ? "" : lastMatchedItem.optString("id", "");
        draft.matchedKeyword = TextUtils.isEmpty(lastMatchedKeyword) ? "" : lastMatchedKeyword;
        if (lastSubmittedScanEvent.canReuse(rawContent, selectedActionCode)) {
            draft.scanEventId = lastSubmittedScanEvent.scanEventId();
            draft.scanEventCode = lastSubmittedScanEvent.scanEventCode();
        }
        draft.parseSummary = buildParseSummary(lastScanAnalysis);
        return draft;
    }

    private String cleanInput(EditText input) {
        return input == null ? "" : input.getText().toString().trim();
    }

    private String getSelectedWorkRequestUnit() {
        String selected = selectedSpinnerText(workUnitSpinner);
        if (WORK_UNIT_OTHER_LABEL.equals(selected)) {
            return cleanInput(workUnitOtherInput);
        }
        return selected;
    }

    private String getSelectedWorkRequestLocation() {
        String selected = selectedSpinnerText(workLocationSpinner);
        if (WORK_LOCATION_OTHER_LABEL.equals(selected)) {
            return cleanInput(workLocationOtherInput);
        }
        return selected;
    }

    private String validateQuantityText(String quantity) {
        if (TextUtils.isEmpty(quantity)) return "";
        try {
            double number = Double.parseDouble(quantity);
            if (number <= 0) {
                return "数量格式不正确，请填写大于 0 的数字，或先留空由管理员审核。";
            }
        } catch (Exception ignored) {
            return "数量格式不正确，请填写数字，或先留空由管理员审核。";
        }
        return "";
    }

    private String getSelectedWorkRequestPriority() {
        if (workPrioritySpinner == null) return "normal";
        int position = workPrioritySpinner.getSelectedItemPosition();
        if (position < 0 || position >= WORK_REQUEST_PRIORITY_VALUES.length) return "normal";
        return WORK_REQUEST_PRIORITY_VALUES[position];
    }

    private String buildWorkRequestConfirmationText(WorkRequestDraft draft) {
        StringBuilder builder = new StringBuilder();
        builder.append("当前场景：").append(draft.sceneLabel).append("\n\n");
        builder.append("原始扫码内容：\n").append(FieldScreenText.raw(shortText(draft.rawContent, 180))).append("\n\n");
        builder.append("命中二维码：").append(TextUtils.isEmpty(draft.matchedQrCode) ? "未命中" : FieldScreenText.raw(draft.matchedQrCode)).append("\n");
        builder.append("关联扫码流水：")
            .append(TextUtils.isEmpty(draft.scanEventCode) ? "提交时会一并保存扫码记录" : draft.scanEventCode)
            .append("\n");
        builder.append("数量：").append(FieldScreenText.raw(readable(draft.quantity))).append("\n");
        builder.append("单位：").append(FieldScreenText.raw(readable(draft.unit))).append("\n");
        builder.append("库位 / 现场位置：").append(FieldScreenText.raw(readable(draft.location))).append("\n");
        builder.append("备注：").append(FieldScreenText.raw(readable(draft.remark))).append("\n\n");
        builder.append("提交申请时会一并保存扫码记录。申请提交后，库存暂时保持原数。\n");
        builder.append("提交后进入“待审核”。\n");
        builder.append("不会立即入库，不会立即出库，不会改变库存。\n");
        builder.append("不会重算手册余额，不会修改二维码状态。\n");
        builder.append("管理员审核通过后，才会进入正式业务动作。");
        return builder.toString();
    }

    private void submitWorkRequest(final WorkRequestDraft draft) {
        final String serverBase = getServerBaseFromInput();
        if (TextUtils.isEmpty(serverBase)) {
            showWorkRequestStatus("请先填写服务器地址。", false);
            return;
        }

        final String token = getValidToken();
        if (TextUtils.isEmpty(token)) {
            showWorkRequestStatus("请在设置中登录当前服务器。", false);
            return;
        }

        draft.receiptBucket = receiptBucket();
        setSubmitting(true);
        showWorkRequestStatus("正在保存扫码记录并提交申请。申请提交后，等待网页端人员审核。", null);

        runInBackground(new Runnable() {
            @Override
            public void run() {
                try {
                    String scanEventError = ensureScanEventForWorkRequest(serverBase, token, draft);
                    if (!TextUtils.isEmpty(scanEventError)) {
                        postWorkRequestResult(scanEventError, false, null, draft);
                        return;
                    }

                    JSONObject payload = buildWorkRequestPayload(draft);
                    ApiResponse response = postJson(appendPath(serverBase, "/api/v1/pda-work-requests"), payload, token);
                    if (!response.success) {
                        postWorkRequestResult(buildWorkRequestFailureMessage(response), false, null, draft);
                        return;
                    }

                    JSONObject request = response.body.optJSONObject("data");
                    postWorkRequestResult("作业申请已提交，等待管理员审核。当前库存尚未变化。", true, request, draft);
                } catch (Exception error) {
                    postWorkRequestResult(
                        "连接失败。请核对演示服务器地址和电脑上的服务状态。详情：" + toReadableNetworkError(error),
                        false,
                        null,
                        draft
                    );
                }
            }
        });
    }

    private String ensureScanEventForWorkRequest(String serverBase, String token, WorkRequestDraft draft) {
        if (!TextUtils.isEmpty(draft.scanEventId)) return "";

        try {
            ScanAnalysis analysis = lastScanAnalysis;
            if (analysis == null || !draft.rawContent.equals(analysis.rawContent)) {
                analysis = analyzeScanContent(draft.rawContent);
            }
            draft.parseSummary = buildParseSummary(analysis);

            boolean matched = !TextUtils.isEmpty(draft.matchedQrCode);
            String qrCodeForApi = matched ? draft.matchedQrCode : draft.rawContent;
            JSONObject scanPayload = buildScanEventPayload(
                draft.rawContent,
                draft.actionCode,
                qrCodeForApi,
                matched,
                draft.matchedKeyword,
                analysis,
                draft.submitTime
            );

            ApiResponse scanResponse = postJson(appendPath(serverBase, "/api/v1/scan-events"), scanPayload, token);
            if (!scanResponse.success) {
                return buildScanEventRequiredMessage(scanResponse.message);
            }

            JSONObject event = scanResponse.body.optJSONObject("data");
            if (event == null || TextUtils.isEmpty(event.optString("id", ""))) {
                return buildScanEventRequiredMessage("服务器未返回扫码流水编号");
            }

            draft.scanEventId = event.optString("id", "");
            draft.scanEventCode = event.optString("eventCode", "");
            return "";
        } catch (Exception error) {
            return buildScanEventRequiredMessage(toReadableNetworkError(error));
        }
    }

    private String buildScanEventRequiredMessage(String detail) {
        StringBuilder builder = new StringBuilder();
        builder.append("扫码记录未保存，作业申请尚未提交。请检查连接和账号权限。");
        if (!TextUtils.isEmpty(detail)) {
            builder.append("\n详情：").append(detail);
        }
        return builder.toString();
    }

    private String buildWorkRequestFailureMessage(ApiResponse response) {
        if ("PDA_WORK_REQUEST_DUPLICATE_OPEN".equals(response.errorCode)) {
            String existingCode = response.errorDetails == null ? "" : response.errorDetails.optString("existingRequestCode", "");
            StringBuilder builder = new StringBuilder();
            builder.append("该扫码已存在待审核作业申请");
            if (!TextUtils.isEmpty(existingCode)) {
                builder.append("：").append(existingCode);
            }
            builder.append("，请到网页端处理。");
            return builder.toString();
        }
        return "提交失败：" + response.message;
    }

    private JSONObject buildWorkRequestPayload(WorkRequestDraft draft) throws Exception {
        JSONObject payload = new JSONObject();
        payload.put("workType", draft.actionCode);
        payload.put("priority", draft.priority);
        payload.put("rawScanContent", draft.rawContent);
        payload.put("submittedDeviceCode", PDA_DEVICE_CODE);
        payload.put("submittedDeviceName", PDA_DEVICE_NAME);
        payload.put("title", buildWorkRequestTitle(draft));
        payload.put("description", sceneDescription(draft.actionCode) + " PDA 待审核作业申请；当前库存尚未变化。");

        putIfPresent(payload, "scanEventId", draft.scanEventId);
        putIfPresent(payload, "internalQrCodeId", draft.matchedQrCodeId);
        putIfPresent(payload, "internalQrCode", draft.matchedQrCode);
        putIfPresent(payload, "matchedKeyword", draft.matchedKeyword);
        putIfPresent(payload, "parseSummary", draft.parseSummary);
        putIfPresent(payload, "quantity", draft.quantity);
        putIfPresent(payload, "unit", draft.unit);
        putIfPresent(payload, "warehouseLocation", draft.location);
        putIfPresent(payload, "siteLocation", draft.location);
        putIfPresent(payload, "siteRemark", buildWorkRequestSiteRemark(draft));
        putIfPresent(payload, "photoEvidenceJson", draft.photoEvidence);

        if (lastMatchedItem != null) {
            putIfPresent(payload, "manualId", firstNonEmpty(optText(lastMatchedItem, "manualId"), nestedText(lastMatchedItem, "manual", "id")));
            putIfPresent(payload, "materialId", firstNonEmpty(optText(lastMatchedItem, "materialId"), nestedText(lastMatchedItem, "material", "id")));
            putIfPresent(payload, "productItemId", firstNonEmpty(optText(lastMatchedItem, "productItemId"), nestedText(lastMatchedItem, "productItem", "id")));
            putIfPresent(payload, "batchNo", optText(lastMatchedItem, "batchNoSnapshot"));
            putIfPresent(payload, "packageInfo", buildPackageInfo(lastMatchedItem));
        }
        return payload;
    }

    private void putIfPresent(JSONObject payload, String key, String value) throws Exception {
        if (!TextUtils.isEmpty(value)) {
            payload.put(key, value);
        }
    }

    private String firstNonEmpty(String first, String second) {
        return !TextUtils.isEmpty(first) ? first : second;
    }

    private String buildWorkRequestTitle(WorkRequestDraft draft) {
        String code = !TextUtils.isEmpty(draft.matchedQrCode) ? draft.matchedQrCode : shortText(draft.rawContent, 36);
        return draft.sceneLabel + "申请 - " + code;
    }

    private String buildWorkRequestSiteRemark(WorkRequestDraft draft) {
        StringBuilder builder = new StringBuilder();
        if (!TextUtils.isEmpty(draft.remark)) {
            builder.append(draft.remark).append("\n");
        }
        builder.append("PDA 作业申请；状态待审核；库存尚未变化。");
        if (TextUtils.isEmpty(draft.scanEventId)) {
            builder.append("\n提交申请时会一并保存扫码记录。");
        } else {
            builder.append("\n关联扫码流水=").append(draft.scanEventCode);
        }
        builder.append("\nrawScanContent=").append(draft.rawContent);
        builder.append("\nscanSource=").append(PDA_SCAN_SOURCE);
        builder.append("\nclientTime=").append(draft.submitTime);
        return builder.toString();
    }

    private String buildPackageInfo(JSONObject item) {
        List<String> parts = new ArrayList<>();
        addPackagePart(parts, "包装类型", optText(item, "packageType"));
        addPackagePart(parts, "包装单位", optText(item, "packageUnit"));
        addPackagePart(parts, "包装规则", nestedText(item, "packageRule", "ruleCode"));
        if (parts.isEmpty()) return "";
        return joinPreview(parts, 4);
    }

    private void addPackagePart(List<String> parts, String label, String value) {
        if (!TextUtils.isEmpty(value)) {
            parts.add(label + "=" + value);
        }
    }

    private void postWorkRequestResult(
        final String message,
        final boolean success,
        final JSONObject request,
        final WorkRequestDraft draft
    ) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                setSubmitting(false);
                if (!draft.receiptBucket.equals(receiptBucket())) return;
                if (!TextUtils.isEmpty(draft.scanEventId)) {
                    lastSubmittedScanEvent.remember(draft.scanEventId, draft.scanEventCode, draft.rawContent, draft.actionCode);
                }
                showWorkRequestStatus(buildWorkRequestStatusText(message, success, request, draft), success);
                if (success && request != null) {
                    lastSubmittedScanEvent.markWorkRequestSubmitted(request.optString("requestCode", ""));
                    saveRecentWorkRequest(draft.receiptBucket, request, draft);
                    renderRecentSubmissions();
                    showSubmitResultActions();
                } else {
                    hideSubmitResultActions();
                }
                focusScanInput();
            }
        });
    }

    private String buildWorkRequestStatusText(String message, boolean success, JSONObject request, WorkRequestDraft draft) {
        if (!success || request == null) {
            return message + "\n失败时不会写入本机成功记录，也不会改库存。";
        }

        StringBuilder builder = new StringBuilder();
        builder.append(message).append("\n");
        appendDetail(builder, "作业申请编号", request.optString("requestCode", ""));
        appendDetail(builder, "状态", "submitted".equals(request.optString("status", "")) ? "待审核" : request.optString("status", ""));
        appendDetail(builder, "作业类型", draft.sceneLabel);
        appendDetail(builder, "数量", draft.quantity);
        appendDetail(builder, "单位", draft.unit);
        appendDetail(builder, "库位 / 现场位置", draft.location);
        appendDetail(builder, "二维码", TextUtils.isEmpty(draft.matchedQrCode) ? shortText(draft.rawContent, DISPLAY_TEXT_LIMIT) : draft.matchedQrCode);
        appendDetail(builder, "关联扫码流水", draft.scanEventCode);
        appendDetail(builder, "提交人", prefs.getString(KEY_USER_EMAIL, ""));
        appendDetail(builder, "提交时间", request.optString("submittedAt", draft.submitTime));
        builder.append("作业申请已进入系统待审核区，当前库存尚未变化。");
        return builder.toString();
    }

    private void saveRecentSubmission(String bucket, JSONObject event, String rawContent, String matchedKeyword, boolean matched, String submitTime) {
        JSONObject record = new JSONObject();
        try {
            record.put("recordType", RECORD_TYPE_SCAN_EVENT);
            record.put("eventCode", event.optString("eventCode", "未返回"));
            record.put("actionCode", selectedActionCode);
            record.put("resultStatus", event.optString("resultStatus", ""));
            record.put("confirmationStatus", event.optString("confirmationStatus", ""));
            record.put("rawScanContent", rawContent);
            record.put("matchedKeyword", matchedKeyword);
            record.put("matched", matched);
            record.put("submittedAt", submitTime);
            rememberReceipt(bucket, record);
        } catch (Exception ignored) {
            // 本机最近记录只是现场查看用，失败不影响服务器扫码流水。
        }
    }

    private void saveRecentWorkRequest(String bucket, JSONObject request, WorkRequestDraft draft) {
        JSONObject record = new JSONObject();
        try {
            record.put("recordType", RECORD_TYPE_WORK_REQUEST);
            record.put("requestCode", request.optString("requestCode", "未返回"));
            record.put("status", request.optString("status", "submitted"));
            record.put("actionCode", draft.actionCode);
            record.put("rawScanContent", draft.rawContent);
            record.put("internalQrCode", request.optString("internalQrCode", draft.matchedQrCode));
            record.put("scanEventId", draft.scanEventId);
            record.put("scanEventCode", draft.scanEventCode);
            record.put("quantity", draft.quantity);
            record.put("unit", draft.unit);
            record.put("warehouseLocation", draft.location);
            record.put("submittedAt", request.optString("submittedAt", draft.submitTime));
            rememberReceipt(bucket, record);
        } catch (Exception ignored) {
            // 本机最近记录只是现场查看用，失败不影响服务器作业申请。
        }
    }

    private void rememberReceipt(String bucket, JSONObject record) throws Exception {
        if (bucket.isEmpty()) return;
        JSONArray existing = new JSONArray(prefs.getString(bucket, "[]"));
        JSONArray next = new JSONArray().put(record);
        for (int i = 0; i < existing.length() && next.length() < RECENT_SUBMISSION_LIMIT; i++) {
            JSONObject previous = existing.optJSONObject(i);
            if (previous != null) next.put(previous);
        }
        prefs.edit().putString(bucket, next.toString()).apply();
    }

    private String receiptBucket() {
        if (prefs == null || !PdaSessionAccess.isActive(prefs.getString(KEY_TOKEN, ""),
                prefs.getLong(KEY_EXPIRES_AT, 0), System.currentTimeMillis())) return "";
        return prefs.getString(KEY_RECEIPT_BUCKET, "");
    }

    @Override
    protected void onFieldLanguageChanged() {
        if (currentVisiblePage == recentPage && recentRecordRows != null) renderRecentSubmissions();
    }

    private void renderRecentSubmissions() {
        if (recentRecordRows == null) return;
        recentRecordRows.removeAllViews();
        String bucket = receiptBucket();
        try {
            JSONArray records = bucket.isEmpty() ? new JSONArray() : new JSONArray(prefs.getString(bucket, "[]"));
            for (int i = 0; i < records.length(); i++) {
                JSONObject record = records.optJSONObject(i);
                if (record == null) continue;
                boolean request = RECORD_TYPE_WORK_REQUEST.equals(record.optString("recordType"));
                String code = record.optString(request ? "requestCode" : "eventCode", "");
                String label = getString(request ? R.string.recent_work_request : R.string.recent_scan);
                Button opener = new Button(this, null, 0, R.style.FieldSecondary);
                opener.setAllCaps(false);
                opener.setGravity(android.view.Gravity.START | android.view.Gravity.CENTER_VERTICAL);
                opener.setText(label + "  " + code + "\n" + displayPhrase(actionLabel(record.optString("actionCode", "query"))));
                opener.setOnClickListener(view -> {
                    if (!bucket.equals(receiptBucket())) { renderRecentSubmissions(); return; }
                    AlertDialog details = new AlertDialog.Builder(this)
                        .setTitle(label + "  " + code)
                        .setMessage(displayPhrase(receiptDetails(record, request)))
                        .setPositiveButton(R.string.close_record_detail, null).create();
                    details.setOnDismissListener(dialog -> restoreRecordFocus(view));
                    details.show();
                });
                recentRecordRows.addView(opener);
            }
            recentSubmissionsText.setVisibility(recentRecordRows.getChildCount() == 0 ? View.VISIBLE : View.GONE);
            recentSubmissionsText.setText(getString(bucket.isEmpty() ? R.string.recent_sign_in : R.string.recent_empty));
        } catch (Exception error) {
            recentSubmissionsText.setVisibility(View.VISIBLE);
            recentSubmissionsText.setText("最近扫码流水：本机记录读取失败，不影响服务器扫码流水。");
        }
    }

    private String receiptDetails(JSONObject record, boolean request) {
        StringBuilder details = new StringBuilder();
        appendDetail(details, "场景", actionLabel(record.optString("actionCode", "query")));
        if (request) {
            String status = record.optString("status", "");
            appendDetail(details, "当前状态", "submitted".equals(status) ? "待审核" : status);
            appendDetail(details, "二维码", firstNonEmpty(record.optString("internalQrCode"), record.optString("rawScanContent")));
            appendDetail(details, "关联扫码流水", record.optString("scanEventCode"));
            appendDetail(details, "数量", record.optString("quantity"));
            appendDetail(details, "单位", record.optString("unit"));
            appendDetail(details, "库位", record.optString("warehouseLocation"));
        } else {
            String status = record.optString("resultStatus", "");
            appendDetail(details, "扫码结果", "success".equalsIgnoreCase(status) ? "成功" : status);
            appendDetail(details, "是否命中二维码台账", record.optBoolean("matched", false) ? "是" : "否");
            appendDetail(details, "二维码", record.optString("rawScanContent"));
        }
        appendDetail(details, "提交时间", record.optString("submittedAt"));
        return details.toString().trim();
    }

    private void showSubmitStatus(String message, Boolean success) {
        submitStatusText.setText(message);
        submitStatusText.setTextColor(colorForStatus(success));
    }

    private void showWorkRequestStatus(String message, Boolean success) {
        if (workRequestStatusText == null) return;
        workRequestStatusText.setText(message);
        workRequestStatusText.setTextColor(colorForStatus(success));
    }

    private void showSubmitResultActions() {
        if (submitResultActionsCard != null) {
            submitResultActionsCard.setVisibility(View.VISIBLE);
        }
    }

    private void hideSubmitResultActions() {
        if (submitResultActionsCard != null) {
            submitResultActionsCard.setVisibility(View.GONE);
        }
    }

    private void setSubmitting(boolean submitting) {
        testConnectionButton.setEnabled(!submitting);
        loginButton.setEnabled(!submitting);
        queryQrButton.setEnabled(!submitting);
        clearScanButton.setEnabled(!submitting);
        actionSpinner.setEnabled(!submitting);
        scanInput.setEnabled(!submitting);
        setWorkRequestInputsEnabled(!submitting);
        setSceneButtonsEnabled(!submitting);
        submitScanButton.setEnabled(!submitting && submitScanButton.isEnabled());
        if (submitWorkRequestButton != null) {
            setWorkRequestSubmitButtonEnabled(!submitting && submitWorkRequestButton.isEnabled());
        }
        if (!submitting) {
            updateSubmitButtonState();
        }
    }

    private void postQrResult(final String message, final boolean success, final JSONObject item) {
        postQrResult(message, success, item, null);
    }

    private void postQrResult(final String message, final boolean success, final JSONObject item, final String detailText) {
        postQrResult(message, success, item, detailText, null, null);
    }

    private void postQrResult(
        final String message,
        final boolean success,
        final JSONObject item,
        final String detailText,
        final ScanAnalysis analysis,
        final QrLookupResult lookupResult
    ) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                setBusy(false, false, false);
                if (analysis != null) {
                    lastScanAnalysis = analysis;
                }
                lastLookupResult = lookupResult;
                lastMatchedItem = item;
                lastMatchedKeyword = lookupResult == null ? "" : lookupResult.hitKeyword;
                boolean hasDetailText = !TextUtils.isEmpty(detailText);
                showScanStatus(message + (item == null && !hasDetailText ? "\n上次详情如有显示仍保留。" : ""), success);
                if (hasDetailText) {
                    qrDetailText.setText(detailText);
                    updateBoundaryText(item);
                } else if (item != null) {
                    qrDetailText.setText(buildQrDetailText(item));
                    updateBoundaryText(item);
                } else {
                    updateBoundaryText(null);
                }
                if (item != null) {
                    showHorizontalLabelPreview(item);
                } else {
                    hideHorizontalLabelPreview();
                }
                updateSubmitButtonState();
                if (currentVisiblePage == scanPage && !isFinishing() && !isDestroyed()) {
                    AlertDialog.Builder dialog = new AlertDialog.Builder(MainActivity.this)
                        .setTitle(R.string.qr_detail_title)
                        .setMessage(displayPhrase(hasDetailText ? detailText : message))
                        .setPositiveButton(R.string.close_record_detail, null);
                    if (item != null) dialog.setNeutralButton(R.string.open_label_preview, null);
                    AlertDialog details = dialog.create();
                    details.setOnDismissListener(d -> restoreRecordFocus(queryQrButton));
                    details.show();
                    if (item != null) {
                        Button preview = details.getButton(AlertDialog.BUTTON_NEUTRAL);
                        preview.setOnClickListener(view -> showFullScreenLabelPreview(view));
                    }
                }
            }
        });
    }

    private void hideHorizontalLabelPreview() {
        hideFullScreenLabelPreview();
        recycleInlineLabelPreviewBitmap();
        lastHorizontalLabelPreviewData = null;
        if (horizontalLabelPreviewCard != null) {
            horizontalLabelPreviewCard.setVisibility(View.GONE);
        }
        showBusinessTestLabelPrintStatus("业务测试打印：待命中内部二维码台账。", null);
        showBusinessTestLabelPrintError("最近测试打印错误：无。", null);
        clearFormalLabelPrintLocalState();
        updateBusinessTestLabelPrintButton();
    }

    private void showHorizontalLabelPreview(JSONObject item) {
        if (horizontalLabelPreviewCard == null || item == null) return;

        LabelPreviewData data = buildLabelPreviewData(item);
        lastHorizontalLabelPreviewData = data;
        renderInlineLabelPreview(data);
        horizontalLabelPreviewCard.setVisibility(View.VISIBLE);
        boolean k319Ready = isActiveK319Connection();
        showBusinessTestLabelPrintStatus(
            k319Ready
                ? "业务测试打印：K319 已连接。请核对预览后点击测试打印。"
                : "业务测试打印：已生成预览。打印前请先到 K319 蓝牙连接测试页连接打印机。",
            k319Ready ? true : null
        );
        showBusinessTestLabelPrintError("最近测试打印错误：无。测试打印不写后端、不改库存或二维码状态。", null);
        if (isCurrentFormalPrintMaterialAllowed()) {
            showFormalLabelPrintStatus(
                k319Ready
                    ? "正式打印：原料标签已可核对。点击正式打印前请确认内容和 K319。"
                    : getString(R.string.k319_formal_no_k319),
                k319Ready ? true : null
            );
            showFormalLabelPrintError("正式打印提示：会生成打印记录和审计日志；不等于入库，不修改库存或二维码状态。", null);
        } else {
            showFormalLabelPrintStatus(getString(R.string.k319_formal_non_material_blocked), false);
            showFormalLabelPrintError("正式打印提示：当前对象仍可测试打印，但不会进入正式打印链路。", false);
        }
        updateBusinessTestLabelPrintButton();
    }

    private LabelPreviewData buildLabelPreviewData(JSONObject item) {
        String qrCode = previewRequired(optText(item, "qrCode"));
        return new LabelPreviewData(
            qrCode,
            labelPreviewSuffix(qrCode),
            labelTypeForPreview(item),
            previewRequired(firstValue(optText(item, "objectTypeName"), optText(item, "objectTypeCode"))),
            previewRequired(previewItemName(item)),
            previewRequired(firstValue(optText(item, "batchNoSnapshot"), optText(item, "supplierBatchNoSnapshot"))),
            previewRequired(previewWeight(item)),
            previewRequired(nestedText(item, "manual", "manualNo")),
            previewRequired(optText(item, "currentLocation"))
        );
    }

    private void renderInlineLabelPreview(LabelPreviewData data) {
        if (data == null) return;
        recycleInlineLabelPreviewBitmap();
        inlineLabelPreviewBitmap = renderK319BusinessTestLabelHorizontalBitmap(data, true);
        if (horizontalLabelBitmapPreviewImage != null) {
            horizontalLabelBitmapPreviewImage.setImageBitmap(inlineLabelPreviewBitmap);
        }
        horizontalLabelQrPreviewView.setCode(data.qrCode);
        horizontalLabelQrShortCodeText.setText("尾号：" + data.qrSuffix);
        horizontalLabelLogoText.setText("CATHODE DEMO");
        horizontalLabelTitleText.setText(data.labelType);
        horizontalLabelCodeText.setText("编码：" + shortText(data.qrCode, 52));
        horizontalLabelObjectTypeText.setText("对象：" + shortText(data.objectType, 28));
        horizontalLabelNameText.setText("名称：" + shortText(data.itemName, 34));
        horizontalLabelBatchText.setText("批次：" + shortText(data.batchNo, 32));
        horizontalLabelWeightText.setText("净重：" + shortText(data.weight, 28));
        horizontalLabelManualText.setText("手册：" + shortText(data.manual, 30));
        horizontalLabelLocationText.setText("库位：" + shortText(data.location, 30));
        horizontalLabelSourceText.setText("");
        horizontalLabelSourceText.setVisibility(View.GONE);
        horizontalLabelTimeText.setText("");
        horizontalLabelTimeText.setVisibility(View.GONE);
        horizontalLabelBoundaryText.setText("测试打印 / 非正式标签 / 打印不等于入库");
        horizontalLabelPreviewNoteText.setText("实时预览：点击卡片可放大全屏查看。预览与打印共用位图主体；左侧 QR 为视觉占位，纸面真实可扫 QR 由 K319 指令叠加。测试打印需二次确认，不写后端、不改库存、手册余额或二维码状态。");
    }

    private void restoreRecordFocus(View opener) {
        opener.post(() -> {
            if (!isFinishing() && !isDestroyed() && opener.isShown() && opener.isAttachedToWindow()) {
                opener.requestFocusFromTouch();
            }
        });
    }

    private void showFullScreenLabelPreview(View opener) {
        if (isFullScreenLabelPreviewVisible()) return;
        if (fullScreenLabelPreviewOverlay == null || lastHorizontalLabelPreviewData == null) return;
        if (horizontalLabelPreviewCard == null || horizontalLabelPreviewCard.getVisibility() != View.VISIBLE) return;
        ViewGroup parent = (ViewGroup) fullScreenLabelPreviewOverlay.getParent();
        int index = parent.indexOfChild(fullScreenLabelPreviewOverlay);
        ViewGroup.LayoutParams layout = fullScreenLabelPreviewOverlay.getLayoutParams();
        parent.removeView(fullScreenLabelPreviewOverlay);
        Dialog preview = new Dialog(this, android.R.style.Theme_Material_Light_NoActionBar_Fullscreen);
        labelPreviewDialog = preview;
        preview.setTitle(R.string.open_label_preview);
        preview.setContentView(fullScreenLabelPreviewOverlay);
        fullScreenLabelPreviewOverlay.setVisibility(View.VISIBLE);
        renderFullScreenLabelPreview(lastHorizontalLabelPreviewData);
        preview.setOnDismissListener(dialog -> {
            ((ViewGroup) fullScreenLabelPreviewOverlay.getParent()).removeView(fullScreenLabelPreviewOverlay);
            fullScreenLabelPreviewOverlay.setVisibility(View.GONE);
            parent.addView(fullScreenLabelPreviewOverlay, index, layout);
            labelPreviewDialog = null;
            recycleFullScreenLabelPreviewBitmap();
            restoreRecordFocus(opener);
        });
        preview.show();
        preview.findViewById(R.id.closeLabelPreviewButton).requestFocusFromTouch();
        resizeFullScreenLabelPreviewSurface();
    }

    private void hideFullScreenLabelPreview() {
        if (labelPreviewDialog != null) labelPreviewDialog.dismiss();
    }

    private boolean isFullScreenLabelPreviewVisible() {
        return labelPreviewDialog != null && labelPreviewDialog.isShowing();
    }

    private void renderFullScreenLabelPreview(LabelPreviewData data) {
        if (data == null) return;
        recycleFullScreenLabelPreviewBitmap();
        fullScreenLabelPreviewBitmap = renderK319BusinessTestLabelHorizontalBitmap(data, true);
        if (fullScreenLabelBitmapPreviewImage != null) {
            fullScreenLabelBitmapPreviewImage.setImageBitmap(fullScreenLabelPreviewBitmap);
        }
        fullScreenLabelQrPreviewView.setCode(data.qrCode);
        fullScreenLabelQrShortCodeText.setText("尾号：" + data.qrSuffix);
        fullScreenLabelLogoText.setText("CATHODE DEMO");
        fullScreenLabelTitleText.setText(data.labelType);
        fullScreenLabelCodeText.setText("编码：" + shortText(data.qrCode, 64));
        fullScreenLabelObjectTypeText.setText("对象：" + shortText(data.objectType, 36));
        fullScreenLabelNameText.setText("名称：" + shortText(data.itemName, 42));
        fullScreenLabelBatchText.setText("批次：" + shortText(data.batchNo, 38));
        fullScreenLabelWeightText.setText("净重：" + shortText(data.weight, 32));
        fullScreenLabelManualText.setText("手册：" + shortText(data.manual, 36));
        fullScreenLabelLocationText.setText("库位：" + shortText(data.location, 36));
        fullScreenLabelBoundaryText.setText("测试打印 / 非正式标签 / 打印不等于入库");
    }

    private void recycleLabelPreviewBitmaps() {
        recycleInlineLabelPreviewBitmap();
        recycleFullScreenLabelPreviewBitmap();
    }

    private void recycleInlineLabelPreviewBitmap() {
        if (horizontalLabelBitmapPreviewImage != null) {
            horizontalLabelBitmapPreviewImage.setImageDrawable(null);
        }
        if (inlineLabelPreviewBitmap != null && !inlineLabelPreviewBitmap.isRecycled()) {
            inlineLabelPreviewBitmap.recycle();
        }
        inlineLabelPreviewBitmap = null;
    }

    private void recycleFullScreenLabelPreviewBitmap() {
        if (fullScreenLabelBitmapPreviewImage != null) {
            fullScreenLabelBitmapPreviewImage.setImageDrawable(null);
        }
        if (fullScreenLabelPreviewBitmap != null && !fullScreenLabelPreviewBitmap.isRecycled()) {
            fullScreenLabelPreviewBitmap.recycle();
        }
        fullScreenLabelPreviewBitmap = null;
    }

    private void resizeFullScreenLabelPreviewSurface() {
        if (fullScreenLabelPreviewViewport == null || fullScreenLabelPreviewSurface == null) return;
        fullScreenLabelPreviewViewport.post(new Runnable() {
            @Override
            public void run() {
                int availableWidth = fullScreenLabelPreviewViewport.getWidth() - dp(8);
                int availableHeight = fullScreenLabelPreviewViewport.getHeight() - dp(8);
                if (availableWidth <= 0 || availableHeight <= 0) return;

                // The surface keeps the label's natural 130:76 ratio, then the view is rotated.
                // After rotation, visual width = surface height and visual height = surface width.
                int width = availableHeight;
                int height = width * 76 / 130;
                if (height > availableWidth) {
                    height = availableWidth;
                    width = height * 130 / 76;
                }

                ViewGroup.LayoutParams params = fullScreenLabelPreviewSurface.getLayoutParams();
                params.width = width;
                params.height = height;
                fullScreenLabelPreviewSurface.setLayoutParams(params);
            }
        });
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private String labelPreviewSuffix(String value) {
        if (TextUtils.isEmpty(value) || "未维护".equals(value)) return "未维护";
        int start = Math.max(0, value.length() - 12);
        return value.substring(start);
    }

    private String labelTypeForPreview(JSONObject item) {
        String typeCode = optText(item, "objectTypeCode");
        String typeName = optText(item, "objectTypeName");
        String combined = (typeCode + " " + typeName).toUpperCase(Locale.US);
        if (combined.contains("YL") || typeName.contains("原料")) return "原料标签";
        if (combined.contains("QQT") || typeName.contains("前驱体") || typeName.contains("中间品")) return "前驱体 / 中间品标签";
        if (combined.contains("CP") || typeName.contains("成品")) return "成品标签";
        return "内部二维码标签";
    }

    private String previewItemName(JSONObject item) {
        String materialName = nestedText(item, "material", "name");
        String productName = nestedText(item, "productItem", "name");
        return firstValue(optText(item, "itemNameSnapshot"), materialName, productName);
    }

    private String previewWeight(JSONObject item) {
        String weight = firstValue(optText(item, "netWeightLabel"), optText(item, "netWeight"));
        String unit = optText(item, "weightUnit");
        if (TextUtils.isEmpty(weight)) return "";
        if (!TextUtils.isEmpty(unit) && !weight.contains(unit)) {
            return weight + " " + unit;
        }
        return weight;
    }

    private String previewRequired(String value) {
        return TextUtils.isEmpty(value) ? "未维护" : value;
    }

    private String firstValue(String... values) {
        if (values == null) return "";
        for (String value : values) {
            if (!TextUtils.isEmpty(value)) return value;
        }
        return "";
    }

    private String buildQrDetailText(JSONObject item) {
        String materialName = nestedText(item, "material", "name");
        String materialCode = nestedText(item, "material", "code");
        String productName = nestedText(item, "productItem", "name");
        String productCode = nestedText(item, "productItem", "code");
        String itemName = optText(item, "itemNameSnapshot");
        if (TextUtils.isEmpty(itemName)) {
            itemName = !TextUtils.isEmpty(materialName) ? materialName : productName;
        }
        String itemCode = !TextUtils.isEmpty(materialCode) ? materialCode : productCode;

        StringBuilder builder = new StringBuilder();
        builder.append("【二维码基础】\n");
        appendDetail(builder, "二维码编号", optText(item, "qrCode"));
        appendDetail(builder, "对象类型编码", optText(item, "objectTypeCode"));
        appendDetail(builder, "对象类型名称", optText(item, "objectTypeName"));
        appendDetail(builder, "当前状态", optText(item, "status"));
        appendDetail(builder, "保税相关", item.has("bondedFlag") && !item.isNull("bondedFlag") ? (item.optBoolean("bondedFlag", false) ? "是" : "否") : "");
        appendDetail(builder, "创建时间", optText(item, "createdAt"));

        builder.append("\n【物料 / 产品】\n");
        appendDetail(builder, "名称", itemName);
        appendDetail(builder, "编码", itemCode);
        appendDetail(builder, "批号", optText(item, "batchNoSnapshot"));
        appendDetail(builder, "供应商批号", optText(item, "supplierBatchNoSnapshot"));
        appendDetail(builder, "供应商包装号", optText(item, "supplierPackageNoSnapshot"));

        builder.append("\n【重量和包装】\n");
        appendDetail(builder, "净重", optText(item, "netWeightLabel"));
        appendDetail(builder, "毛重", optText(item, "grossWeightLabel"));
        appendDetail(builder, "重量单位", optText(item, "weightUnit"));
        appendDetail(builder, "包装类型", optText(item, "packageType"));
        appendDetail(builder, "包装单位", optText(item, "packageUnit"));
        appendDetail(builder, "包装规则", nestedText(item, "packageRule", "ruleCode"));

        builder.append("\n【手册和库位】\n");
        appendDetail(builder, "所属手册", nestedText(item, "manual", "manualNo"));
        appendDetail(builder, "当前库位", optText(item, "currentLocation"));
        appendDetail(builder, "打印状态", optText(item, "printStatus"));
        appendDetail(builder, "打印次数", item.has("printCount") && !item.isNull("printCount") ? String.valueOf(item.optInt("printCount", 0)) : "");

        builder.append("\n【业务关联】\n");
        appendDetail(builder, "进口批次", nestedText(item, "importBatch", "importBatchNo"));
        appendDetail(builder, "出口批次", nestedText(item, "exportBatch", "exportBatchNo"));
        appendDetail(builder, "供应商原标签", nestedText(item, "supplierLabelRecord", "recordCode"));
        appendDetail(builder, "备注", optText(item, "remark"));
        appendDetail(builder, "作废原因", optText(item, "voidReason"));

        return builder.toString();
    }

    private void appendDetail(StringBuilder builder, String label, String value) {
        boolean controlled = "识别结果".equals(label) || "扫码动作".equals(label) || "当前状态".equals(label)
            || "扫码结果".equals(label) || "确认状态".equals(label) || "保税相关".equals(label)
            || "是否命中二维码台账".equals(label) || "打印状态".equals(label) || "场景".equals(label);
        builder.append(label).append("：").append(controlled ? readable(value) : FieldScreenText.raw(readable(value))).append("\n");
    }

    private String optText(JSONObject item, String key) {
        if (item == null || item.isNull(key)) return "";
        return item.optString(key, "");
    }

    private String nestedText(JSONObject item, String objectKey, String fieldKey) {
        if (item == null) return "";
        JSONObject nested = item.optJSONObject(objectKey);
        if (nested == null || nested.isNull(fieldKey)) return "";
        return nested.optString(fieldKey, "");
    }

    private String readable(String value) {
        if (TextUtils.isEmpty(value) || "null".equalsIgnoreCase(value)) {
            return "未返回 / 待网页端确认";
        }
        return value;
    }

    private String getServerBaseFromInput() {
        String raw = serverAddressInput.getText().toString().trim();
        if (TextUtils.isEmpty(raw)) return "";

        String value = trimTrailingSlash(raw);
        if (value.endsWith("/api/v1/health")) {
            value = trimTrailingSlash(value.substring(0, value.length() - "/api/v1/health".length()));
        } else if (value.endsWith("/api/health")) {
            value = trimTrailingSlash(value.substring(0, value.length() - "/api/health".length()));
        } else if (value.endsWith("/api/v1")) {
            value = trimTrailingSlash(value.substring(0, value.length() - "/api/v1".length()));
        } else if (value.endsWith("/api")) {
            value = trimTrailingSlash(value.substring(0, value.length() - "/api".length()));
        }

        if (!value.startsWith("http://") && !value.startsWith("https://")) {
            showConnectionStatus("服务器地址需要以 http:// 或 https:// 开头。", false);
            return "";
        }
        return value;
    }

    private String trimTrailingSlash(String value) {
        String result = value;
        while (result.endsWith("/") && result.length() > 1) {
            result = result.substring(0, result.length() - 1);
        }
        return result;
    }

    private String appendPath(String serverBase, String path) {
        return trimTrailingSlash(serverBase) + path;
    }

    private void runInBackground(Runnable runnable) {
        new Thread(runnable).start();
    }

    private ApiResponse getJson(String urlValue) throws Exception {
        HttpURLConnection connection = openConnection(urlValue);
        connection.setRequestMethod("GET");
        return readResponse(connection);
    }

    private ApiResponse getJson(String urlValue, String token) throws Exception {
        HttpURLConnection connection = openConnection(urlValue);
        connection.setRequestMethod("GET");
        connection.setRequestProperty("Authorization", "Bearer " + token);
        return readResponse(connection);
    }

    private ApiResponse postJson(String urlValue, JSONObject payload) throws Exception {
        return postJson(urlValue, payload, "");
    }

    private ApiResponse postJson(String urlValue, JSONObject payload, String token) throws Exception {
        byte[] body = payload.toString().getBytes(StandardCharsets.UTF_8);
        HttpURLConnection connection = openConnection(urlValue);
        connection.setRequestMethod("POST");
        connection.setDoOutput(true);
        connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
        connection.setRequestProperty("Content-Length", String.valueOf(body.length));
        if (!TextUtils.isEmpty(token)) {
            connection.setRequestProperty("Authorization", "Bearer " + token);
        }
        OutputStream output = connection.getOutputStream();
        output.write(body);
        output.flush();
        output.close();
        return readResponse(connection);
    }

    private HttpURLConnection openConnection(String urlValue) throws Exception {
        URL url = new URL(urlValue);
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setConnectTimeout(REQUEST_TIMEOUT_MS);
        connection.setReadTimeout(REQUEST_TIMEOUT_MS);
        connection.setRequestProperty("Accept", "application/json");
        return connection;
    }

    private ApiResponse readResponse(HttpURLConnection connection) throws Exception {
        int statusCode = connection.getResponseCode();
        InputStream stream = statusCode >= 200 && statusCode < 300
            ? connection.getInputStream()
            : connection.getErrorStream();
        String raw = readStream(stream);
        JSONObject body = TextUtils.isEmpty(raw) ? new JSONObject() : new JSONObject(raw);
        boolean success = statusCode >= 200 && statusCode < 300 && body.optBoolean("success", false);
        String message = body.optString("message", "");
        if (!success) {
            JSONObject error = body.optJSONObject("error");
            String errorCode = "";
            JSONObject errorDetails = null;
            if (error != null) {
                message = error.optString("message", message);
                errorCode = error.optString("code", "");
                errorDetails = error.optJSONObject("details");
            }
            if (TextUtils.isEmpty(message)) {
                message = "服务器返回异常，状态码 " + statusCode;
            }
            connection.disconnect();
            return new ApiResponse(false, message, body, errorCode, errorDetails);
        }
        connection.disconnect();
        return new ApiResponse(success, message, body, "", null);
    }

    private String readStream(InputStream stream) throws Exception {
        if (stream == null) return "";
        BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8));
        StringBuilder builder = new StringBuilder();
        String line;
        while ((line = reader.readLine()) != null) {
            builder.append(line);
        }
        reader.close();
        return builder.toString();
    }

    private String toReadableNetworkError(Exception error) {
        String message = error.getMessage();
        if (TextUtils.isEmpty(message)) {
            return "未能连接演示服务。使用真机时，请检查 USB 连接和端口转发。";
        }
        if (message.contains("timed out")) {
            return "连接超时。请确认电脑上的演示服务已启动，并核对设备上的服务器地址。";
        }
        if (message.contains("Connection refused")) {
            return "服务器拒绝连接，请确认后端 3001 端口已启动。";
        }
        if (message.contains("Unable to resolve host")) {
            return "无法识别服务器地址，请检查 IP 和端口。";
        }
        return message;
    }

    private String formatTime(long millis) {
        if (millis <= 0) return "-";
        java.text.SimpleDateFormat formatter = new java.text.SimpleDateFormat(
            "yyyy-MM-dd HH:mm",
            java.util.Locale.CHINA
        );
        return formatter.format(new java.util.Date(millis));
    }

    private String isoNow() {
        java.text.SimpleDateFormat formatter = new java.text.SimpleDateFormat(
            "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
            Locale.US
        );
        formatter.setTimeZone(TimeZone.getTimeZone("UTC"));
        return formatter.format(new Date());
    }

    private void postConnectionResult(final String message, final boolean success) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                setBusy(false, false);
                showConnectionStatus(message, success);
                refreshAuthState();
            }
        });
    }

    private void postLoginResult(final String message, final boolean success) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                setBusy(false, false);
                showLoginStatus(message, success);
                if (success) {
                    passwordInput.setText("");
                }
                refreshAuthState();
            }
        });
    }

    private void showConnectionStatus(String message, Boolean success) {
        connectionStatusText.setText(message);
        connectionStatusText.setTextColor(colorForStatus(success));
    }

    private void showLoginStatus(String message, Boolean success) {
        loginStatusText.setText(message);
        loginStatusText.setTextColor(colorForStatus(success));
    }

    private void showScanStatus(String message, Boolean success) {
        scanStatusText.setText(message);
        scanStatusText.setTextColor(colorForStatus(success));
    }

    private int colorForStatus(Boolean success) {
        if (success == null) return COLOR_TEXT_SECONDARY;
        return success ? COLOR_SUCCESS : COLOR_DANGER;
    }

    private void setBusy(boolean testingConnection, boolean loggingIn) {
        testConnectionButton.setEnabled(!testingConnection && !loggingIn);
        loginButton.setEnabled(!testingConnection && !loggingIn);
        queryQrButton.setEnabled(!testingConnection && !loggingIn);
        clearScanButton.setEnabled(!testingConnection && !loggingIn);
        actionSpinner.setEnabled(!testingConnection && !loggingIn);
        scanInput.setEnabled(!testingConnection && !loggingIn);
        setWorkRequestInputsEnabled(!testingConnection && !loggingIn);
        setSceneButtonsEnabled(!testingConnection && !loggingIn);
        updateSubmitButtonState();
        if (submitScanButton != null && (testingConnection || loggingIn)) {
            submitScanButton.setEnabled(false);
        }
        if (submitWorkRequestButton != null && (testingConnection || loggingIn)) {
            setWorkRequestSubmitButtonEnabled(false);
        }
    }

    private void setBusy(boolean testingConnection, boolean loggingIn, boolean queryingQr) {
        testConnectionButton.setEnabled(!testingConnection && !loggingIn && !queryingQr);
        loginButton.setEnabled(!testingConnection && !loggingIn && !queryingQr);
        queryQrButton.setEnabled(!testingConnection && !loggingIn && !queryingQr);
        clearScanButton.setEnabled(!testingConnection && !loggingIn && !queryingQr);
        actionSpinner.setEnabled(!testingConnection && !loggingIn && !queryingQr);
        scanInput.setEnabled(!testingConnection && !loggingIn && !queryingQr);
        setWorkRequestInputsEnabled(!testingConnection && !loggingIn && !queryingQr);
        setSceneButtonsEnabled(!testingConnection && !loggingIn && !queryingQr);
        updateSubmitButtonState();
        if (submitScanButton != null && (testingConnection || loggingIn || queryingQr)) {
            submitScanButton.setEnabled(false);
        }
        if (submitWorkRequestButton != null && (testingConnection || loggingIn || queryingQr)) {
            setWorkRequestSubmitButtonEnabled(false);
        }
    }

    private void setWorkRequestInputsEnabled(boolean enabled) {
        if (workQuantityInput != null) workQuantityInput.setEnabled(enabled);
        if (workUnitSpinner != null) workUnitSpinner.setEnabled(enabled);
        if (workUnitOtherInput != null) workUnitOtherInput.setEnabled(enabled);
        if (workLocationSpinner != null) workLocationSpinner.setEnabled(enabled);
        if (workLocationOtherInput != null) workLocationOtherInput.setEnabled(enabled);
        if (workRemarkInput != null) workRemarkInput.setEnabled(enabled);
        if (workPhotoEvidenceInput != null) workPhotoEvidenceInput.setEnabled(enabled);
        if (workPrioritySpinner != null) workPrioritySpinner.setEnabled(enabled);
    }

    private void setSceneButtonsEnabled(boolean enabled) {
        if (querySceneButton != null) querySceneButton.setEnabled(enabled);
        if (inboundSceneButton != null) inboundSceneButton.setEnabled(enabled);
        if (outsourceIssueSceneButton != null) outsourceIssueSceneButton.setEnabled(enabled);
        if (outsourceReturnSceneButton != null) outsourceReturnSceneButton.setEnabled(enabled);
        if (productionIssueSceneButton != null) productionIssueSceneButton.setEnabled(enabled);
        if (productionOutputSceneButton != null) productionOutputSceneButton.setEnabled(enabled);
        if (exportOutboundSceneButton != null) exportOutboundSceneButton.setEnabled(enabled);
        if (recentRecordsButton != null) recentRecordsButton.setEnabled(enabled);
        if (settingsAccountButton != null) settingsAccountButton.setEnabled(enabled);
        if (k319DeviceTestButton != null) k319DeviceTestButton.setEnabled(enabled);
    }

    private static class ScanAnalysis {
        final String rawContent;
        final boolean urlLike;
        final boolean composite;
        final List<String> fields;
        final List<String> skippedFields;
        final List<String> queryCandidates;

        ScanAnalysis(
            String rawContent,
            boolean urlLike,
            boolean composite,
            List<String> fields,
            List<String> skippedFields,
            List<String> queryCandidates
        ) {
            this.rawContent = rawContent;
            this.urlLike = urlLike;
            this.composite = composite;
            this.fields = fields;
            this.skippedFields = skippedFields;
            this.queryCandidates = queryCandidates;
        }
    }

    private static class QrLookupResult {
        final List<String> attemptedKeywords = new ArrayList<>();
        final List<String> matchedKeywords = new ArrayList<>();
        JSONObject matchedItem;
        String hitKeyword = "";
        String matchedQrCode = "";
        String errorMessage = "";
        boolean multipleMatches = false;
    }

    private static class LabelPreviewData {
        final String qrCode;
        final String qrSuffix;
        final String labelType;
        final String objectType;
        final String itemName;
        final String batchNo;
        final String weight;
        final String manual;
        final String location;

        LabelPreviewData(
            String qrCode,
            String qrSuffix,
            String labelType,
            String objectType,
            String itemName,
            String batchNo,
            String weight,
            String manual,
            String location
        ) {
            this.qrCode = qrCode;
            this.qrSuffix = qrSuffix;
            this.labelType = labelType;
            this.objectType = objectType;
            this.itemName = itemName;
            this.batchNo = batchNo;
            this.weight = weight;
            this.manual = manual;
            this.location = location;
        }
    }

    private static class WorkRequestDraft {
        String receiptBucket = "";
        String rawContent = "";
        String actionCode = "";
        String sceneLabel = "";
        String quantity = "";
        String quantityError = "";
        String unit = "";
        String location = "";
        String remark = "";
        String photoEvidence = "";
        String priority = "normal";
        String submitTime = "";
        String matchedQrCode = "";
        String matchedQrCodeId = "";
        String matchedKeyword = "";
        String scanEventId = "";
        String scanEventCode = "";
        String parseSummary = "";
    }

    private static class ApiResponse {
        final boolean success;
        final String message;
        final JSONObject body;
        final String errorCode;
        final JSONObject errorDetails;

        ApiResponse(boolean success, String message, JSONObject body, String errorCode, JSONObject errorDetails) {
            this.success = success;
            this.message = message;
            this.body = body;
            this.errorCode = errorCode;
            this.errorDetails = errorDetails;
        }
    }
}
