package de.tasdemir.cansblockwelt;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** Huelle um das Spiel. Alles liegt in der App, sie braucht kein Internet und keine Berechtigungen. */
public class MainActivity extends Activity {
  private static final int SICHERN = 1, LADEN = 2;
  private WebView web;
  private volatile String exportText;
  private ValueCallback<Uri[]> dateiWahl;
  private android.speech.tts.TextToSpeech stimme;
  private volatile boolean stimmeDa;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    if (Build.VERSION.SDK_INT >= 28) {
      WindowManager.LayoutParams p = getWindow().getAttributes();
      p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
      getWindow().setAttributes(p);
    }
    stimme = new android.speech.tts.TextToSpeech(this, new android.speech.tts.TextToSpeech.OnInitListener() {
      @Override public void onInit(int status) { if (status == android.speech.tts.TextToSpeech.SUCCESS) stimmeDa = stimme.setLanguage(java.util.Locale.GERMANY) >= 0; }
    });
    starten();
  }

  private void starten() {
    if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true); // nur im Testbau
    web = new WebView(this);
    web.setBackgroundColor(0xFF8FC7F7);
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.setVerticalScrollBarEnabled(false);
    web.setHorizontalScrollBarEnabled(false);
    web.setHapticFeedbackEnabled(false);
    web.setOnLongClickListener(new View.OnLongClickListener() { @Override public boolean onLongClick(View v) { return true; } });
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(true);
    s.setTextZoom(100);
    s.setSupportZoom(false);
    web.addJavascriptInterface(new Bruecke(), "CanApp");
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !r.getUrl().toString().startsWith("file:///android_asset/"); }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { setContentView(new View(MainActivity.this)); v.destroy(); starten(); return true; }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (dateiWahl != null) dateiWahl.onReceiveValue(null);
        dateiWahl = cb;
        try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), LADEN); }
        catch (Exception e) { dateiWahl = null; cb.onReceiveValue(null); }
        return true;
      }
    });
    setContentView(web);
    web.loadUrl("file:///android_asset/index.html");
    vollbild();
  }

  @SuppressWarnings("deprecation")
  private void vollbild() {
    if (Build.VERSION.SDK_INT >= 30) {
      getWindow().setDecorFitsSystemWindows(false);
      WindowInsetsController c = getWindow().getDecorView().getWindowInsetsController();
      if (c != null) { c.hide(WindowInsets.Type.systemBars()); c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); }
    } else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
  }

  private void js(String code) { if (web != null) web.evaluateJavascript(code, null); }

  @Override public void onWindowFocusChanged(boolean da) { super.onWindowFocusChanged(da); if (da) vollbild(); }
  @Override protected void onPause() { js("window.appPause&&appPause(true)"); super.onPause(); }
  @Override protected void onStop() { if (web != null) web.onPause(); super.onStop(); }
  @Override protected void onStart() { super.onStart(); if (web != null) web.onResume(); }
  @Override protected void onResume() { super.onResume(); vollbild(); js("window.appPause&&appPause(false)"); }
  @Override protected void onDestroy() { if (web != null) { web.destroy(); web = null; } if (stimme != null) { stimme.shutdown(); stimme = null; } super.onDestroy(); }

  // Zurueck-Taste: erst Fenster schliessen, dann Menue, im Startbild App verlassen
  @SuppressWarnings("deprecation")
  @Override public void onBackPressed() {
    web.evaluateJavascript("window.zurueck?zurueck():'ende'", new ValueCallback<String>() { @Override public void onReceiveValue(String v) { if (v == null || v.contains("ende")) finish(); } });
  }

  @Override protected void onActivityResult(int was, int wie, Intent i) {
    super.onActivityResult(was, wie, i);
    Uri u = wie == RESULT_OK && i != null ? i.getData() : null;
    if (was == LADEN) { ValueCallback<Uri[]> cb = dateiWahl; dateiWahl = null; if (cb != null) cb.onReceiveValue(u == null ? null : new Uri[] { u }); }
    else if (was == SICHERN && u != null && exportText != null) {
      boolean ok = false;
      try (OutputStream o = getContentResolver().openOutputStream(u, "wt")) { o.write(exportText.getBytes(StandardCharsets.UTF_8)); ok = true; } catch (Exception e) { /* Meldung unten */ }
      js(ok ? "Hud.meldung('Spielstand als Datei gesichert.')" : "Hud.meldung('Das Sichern hat nicht geklappt.')");
    }
  }

  /** Was das Spiel von der App benutzen darf: eigenen Spielstand lesen, schreiben und als Datei sichern. */
  private final class Bruecke {
    private File datei(String k) { return new File(getFilesDir(), k.replaceAll("[^a-z.]", "") + ".json"); }
    @JavascriptInterface public String lesen(String k) {
      File f = datei(k); if (!f.exists()) return null;
      try (InputStream in = new FileInputStream(f)) { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[16384]; int n; while ((n = in.read(b)) > 0) o.write(b, 0, n); return new String(o.toByteArray(), StandardCharsets.UTF_8); } catch (Exception e) { return null; }
    }
    @JavascriptInterface public synchronized boolean schreiben(String k, String v) {
      File f = datei(k), t = new File(f.getPath() + ".neu");
      try (FileOutputStream o = new FileOutputStream(t)) { o.write(v.getBytes(StandardCharsets.UTF_8)); o.getFD().sync(); } catch (Exception e) { return false; }
      return t.renameTo(f);
    }
    @JavascriptInterface public void sprechen(String text) { if (stimme != null && stimmeDa) stimme.speak(text, android.speech.tts.TextToSpeech.QUEUE_FLUSH, null, "can"); }
    @JavascriptInterface public void beenden() { runOnUiThread(new Runnable() { @Override public void run() { finishAndRemoveTask(); } }); }
    @JavascriptInterface public void export(String text) {
      exportText = text;
      runOnUiThread(new Runnable() { @Override public void run() {
        try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, "Cans_Block_Welt_Spielstand.json"), SICHERN); }
        catch (Exception e) { js("Hud.meldung('Hier gibt es keine App zum Speichern von Dateien.')"); }
      } });
    }
  }
}
