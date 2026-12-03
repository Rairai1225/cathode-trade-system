package org.example.cathodetrade.pda;

import android.app.Activity;
import android.content.Context;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.widget.PopupMenu;
import android.widget.Spinner;
import android.widget.TextView;
import java.lang.reflect.Field;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

public class FieldLanguageActivity extends Activity {
    private static final String PREFERENCES = "pda_ui_language";
    private static final String[] CODES = {"zh-CN", "en", "ja"};
    private static final String[] NAMES = {"简体中文", "English", "日本語"};
    private final Map<String, Integer> stringResources = new HashMap<>();
    private final Map<TextView, String> phrases = new HashMap<>();
    private final Map<TextView, String> hints = new HashMap<>();
    private boolean rendering;
    private int language;

    @Override
    protected void attachBaseContext(Context base) {
        String code = base.getSharedPreferences(PREFERENCES, MODE_PRIVATE).getString("locale", CODES[0]);
        int index = 0;
        for (int i = 0; i < CODES.length; i++) if (CODES[i].equals(code)) index = i;
        language = index;
        Configuration config = new Configuration(base.getResources().getConfiguration());
        config.setLocale(Locale.forLanguageTag(CODES[index]));
        super.attachBaseContext(base.createConfigurationContext(config));
    }

    protected void installLanguageMenu() {
        for (String code : CODES) {
            Configuration config = new Configuration(getResources().getConfiguration());
            config.setLocale(Locale.forLanguageTag(code));
            Resources res = createConfigurationContext(config).getResources();
            for (Field field : R.string.class.getFields()) {
                try { int id = field.getInt(null); stringResources.put(res.getString(id), id); }
                catch (IllegalAccessException ignored) { /* Generated R.string IDs are public. */ }
            }
        }
        View button = findViewById(R.id.languageButton);
        button.setOnClickListener(view -> {
            PopupMenu menu = new PopupMenu(this, view);
            for (int i = 0; i < CODES.length; i++) {
                menu.getMenu().add(1, i + 1, i, NAMES[i]);
            }
            menu.getMenu().setGroupCheckable(1, true, true);
            menu.getMenu().findItem(language + 1).setChecked(true);
            menu.setOnMenuItemClickListener(item -> { switchLanguage(item.getItemId() - 1); return true; });
            menu.show();
        });
        bindLabels(findViewById(R.id.pageRoot));
        switchLanguage(language);
    }

    private void bindLabels(View view) {
        if (view.getId() == R.id.horizontalLabelPreviewCard || view.getId() == R.id.fullScreenLabelPreviewSurface) return;
        if (view instanceof Spinner) return; // Original option values are retained by LanguageAdapter.
        if (view instanceof TextView) {
            TextView text = (TextView) view;
            if (text.getHint() != null) hints.put(text, text.getHint().toString());
            if (view instanceof EditText) return; // Never translate typed codes or drafts.
            phrases.put(text, text.getText().toString());
            text.addTextChangedListener(new TextWatcher() {
                public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
                public void onTextChanged(CharSequence s, int start, int before, int count) {}
                public void afterTextChanged(Editable s) {
                    if (rendering) return;
                    String original = s.toString();
                    phrases.put(text, original);
                    String target = displayPhrase(original);
                    if (!target.equals(original)) { rendering = true; text.setText(target); rendering = false; }
                }
            });
        } else if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) bindLabels(group.getChildAt(i));
        }
    }

    private void switchLanguage(int index) {
        language = index;
        getSharedPreferences(PREFERENCES, MODE_PRIVATE).edit().putString("locale", CODES[index]).apply();
        Resources res = getResources();
        Configuration config = new Configuration(res.getConfiguration());
        config.setLocale(Locale.forLanguageTag(CODES[index]));
        res.updateConfiguration(config, res.getDisplayMetrics());
        rendering = true;
        for (Map.Entry<TextView,String> entry : phrases.entrySet()) entry.getKey().setText(displayPhrase(entry.getValue()));
        for (Map.Entry<TextView,String> entry : hints.entrySet()) entry.getKey().setHint(displayPhrase(entry.getValue()));
        rendering = false;
        View button = findViewById(R.id.languageButton);
        button.setContentDescription(getString(R.string.ui_language) + " · " + NAMES[index]);
        findViewById(R.id.horizontalLabelPreviewCard).setContentDescription(getString(R.string.open_label_preview));
        refreshSpinners(findViewById(R.id.pageRoot));
        onFieldLanguageChanged();
    }

    protected void onFieldLanguageChanged() {}

    // The signed paper template stays in its original language. Only the operator interface changes.
    protected String paperText(int id) {
        Configuration config = new Configuration(getResources().getConfiguration());
        config.setLocale(Locale.SIMPLIFIED_CHINESE);
        return createConfigurationContext(config).getString(id);
    }

    protected String displayPhrase(String source) {
        Integer id = stringResources.get(source);
        if (id != null) return getString(id);
        return FieldScreenText.translate(source, language);
    }

    private void refreshSpinners(View view) {
        if (view instanceof Spinner) {
            Spinner s = (Spinner) view;
            if (s.getAdapter() instanceof LanguageAdapter) ((LanguageAdapter)s.getAdapter()).notifyDataSetChanged();
        } else if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup)view;
            for (int i=0;i<group.getChildCount();i++) refreshSpinners(group.getChildAt(i));
        }
    }

    protected class LanguageAdapter extends ArrayAdapter<String> {
        LanguageAdapter(String[] values) { super(FieldLanguageActivity.this, android.R.layout.simple_spinner_item, values); }
        private View show(View view, int index) { ((TextView)view).setText(displayPhrase(getItem(index))); return view; }
        @Override public View getView(int i, View v, ViewGroup p) { return show(super.getView(i,v,p),i); }
        @Override public View getDropDownView(int i, View v, ViewGroup p) { return show(super.getDropDownView(i,v,p),i); }
    }
}
