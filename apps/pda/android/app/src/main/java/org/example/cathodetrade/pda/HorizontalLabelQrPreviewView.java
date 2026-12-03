package org.example.cathodetrade.pda;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.text.TextUtils;
import android.util.AttributeSet;
import android.view.View;

public class HorizontalLabelQrPreviewView extends View {
    private static final int MODULE_COUNT = 29;
    private static final int QUIET_ZONE_MODULES = 2;

    private final Paint blackPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint whitePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint borderPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private String code = "";

    public HorizontalLabelQrPreviewView(Context context) {
        super(context);
        init();
    }

    public HorizontalLabelQrPreviewView(Context context, AttributeSet attrs) {
        super(context, attrs);
        init();
    }

    public HorizontalLabelQrPreviewView(Context context, AttributeSet attrs, int defStyleAttr) {
        super(context, attrs, defStyleAttr);
        init();
    }

    private void init() {
        blackPaint.setColor(Color.BLACK);
        blackPaint.setStyle(Paint.Style.FILL);
        whitePaint.setColor(Color.WHITE);
        whitePaint.setStyle(Paint.Style.FILL);
        borderPaint.setColor(Color.rgb(32, 39, 56));
        borderPaint.setStyle(Paint.Style.STROKE);
        borderPaint.setStrokeWidth(2f);
    }

    public void setCode(String value) {
        code = value == null ? "" : value;
        invalidate();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        int width = getWidth() - getPaddingLeft() - getPaddingRight();
        int height = getHeight() - getPaddingTop() - getPaddingBottom();
        if (width <= 0 || height <= 0) return;

        int size = Math.min(width, height);
        float left = getPaddingLeft() + (width - size) / 2f;
        float top = getPaddingTop() + (height - size) / 2f;
        RectF outer = new RectF(left, top, left + size, top + size);
        canvas.drawRect(outer, whitePaint);
        canvas.drawRect(outer, borderPaint);

        int totalModules = MODULE_COUNT + QUIET_ZONE_MODULES * 2;
        float module = size / (float) totalModules;
        float originX = left + QUIET_ZONE_MODULES * module;
        float originY = top + QUIET_ZONE_MODULES * module;

        drawFinder(canvas, originX, originY, module);
        drawFinder(canvas, originX + (MODULE_COUNT - 7) * module, originY, module);
        drawFinder(canvas, originX, originY + (MODULE_COUNT - 7) * module, module);

        int seed = TextUtils.isEmpty(code) ? 0 : code.hashCode();
        for (int y = 0; y < MODULE_COUNT; y++) {
            for (int x = 0; x < MODULE_COUNT; x++) {
                if (insideFinder(x, y)) continue;
                int mixed = seed ^ (x * 1103515245) ^ (y * 12345) ^ ((x + y) * 97);
                boolean filled = ((mixed >>> ((x + y) % 16)) & 1) == 1;
                if ((x + y) % 7 == 0) filled = true;
                if (!filled) continue;
                canvas.drawRect(
                    originX + x * module,
                    originY + y * module,
                    originX + (x + 1) * module,
                    originY + (y + 1) * module,
                    blackPaint
                );
            }
        }
    }

    private boolean insideFinder(int x, int y) {
        return x < 8 && y < 8
            || x >= MODULE_COUNT - 8 && y < 8
            || x < 8 && y >= MODULE_COUNT - 8;
    }

    private void drawFinder(Canvas canvas, float left, float top, float module) {
        canvas.drawRect(left, top, left + 7 * module, top + 7 * module, blackPaint);
        canvas.drawRect(left + module, top + module, left + 6 * module, top + 6 * module, whitePaint);
        canvas.drawRect(left + 2 * module, top + 2 * module, left + 5 * module, top + 5 * module, blackPaint);
    }
}
