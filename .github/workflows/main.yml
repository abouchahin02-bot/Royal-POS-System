name: Build Royal POS APK

on:
  push:
    branches: [ main ]
  workflow_dispatch:

jobs:
  build-apk:
    runs-on: ubuntu-latest
    timeout-minutes: 45

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '24'

      - name: Setup pnpm
        uses: pnpm/action-setup@v4
        with:
          version: 10

      - name: Get pnpm store directory
        id: pnpm-cache
        shell: bash
        run: echo "STORE_PATH=$(pnpm store path)" >> "$GITHUB_OUTPUT"

      - name: Cache pnpm store
        uses: actions/cache@v4
        with:
          path: ${{ steps.pnpm-cache.outputs.STORE_PATH }}
          key: ${{ runner.os }}-pnpm-${{ hashFiles('artifacts/pos-royal/pnpm-lock.yaml') }}
          restore-keys: |
            ${{ runner.os }}-pnpm-

      - name: Setup Java
        uses: actions/setup-java@v5
        with:
          distribution: 'temurin'
          java-version: '21'

      - name: Accept Android SDK licenses
        run: yes | sdkmanager --licenses > /dev/null || true

      - name: Install dependencies and build pos-royal
        working-directory: artifacts/pos-royal
        env:
          PORT: '3000'
          BASE_PATH: './'
        run: |
          pnpm install --no-frozen-lockfile
          pnpm add @capacitor/core @capawesome/capacitor-torch @zxing/library
          pnpm run build

      - name: Inject native print support into web build
        working-directory: artifacts/pos-royal
        run: |
          for f in dist/public/index.html dist/index.html; do
            if [ -f "$f" ]; then
              sed -i 's|</head>|<script>window.print=function(){if(window.AndroidPrint){AndroidPrint.print();}};</script></head>|' "$f"
              echo "Injected into $f"
            fi
          done

      - name: Initialize or sync Capacitor Android
        working-directory: artifacts/pos-royal
        run: |
          pnpm add -D @capacitor/core @capacitor/cli @capacitor/android
          if [ ! -f capacitor.config.ts ] && [ ! -f capacitor.config.json ]; then
            if [ -f dist/public/index.html ]; then WEB_DIR=dist/public; else WEB_DIR=dist; fi
            pnpm exec cap init "Royal POS" "com.royalpos.app" --web-dir="$WEB_DIR"
          fi
          if [ ! -d android ]; then
            pnpm exec cap add android
          fi
          pnpm exec cap sync android

      - name: Cache Gradle packages and wrapper
        uses: actions/cache@v4
        with:
          path: |
            ~/.gradle/caches
            ~/.gradle/wrapper
          key: ${{ runner.os }}-gradle-${{ hashFiles('artifacts/pos-royal/android/**/*.gradle*', 'artifacts/pos-royal/android/gradle/wrapper/gradle-wrapper.properties') }}
          restore-keys: |
            ${{ runner.os }}-gradle-

      - name: Add Android permissions
        run: |
          python3 - <<'PY'
          from pathlib import Path

          manifest_path = Path("artifacts/pos-royal/android/app/src/main/AndroidManifest.xml")
          content = manifest_path.read_text(encoding="utf-8")

          entries = [
              ("android.permission.CAMERA", '    <uses-permission android:name="android.permission.CAMERA" />'),
              ("android.hardware.camera", '    <uses-feature android:name="android.hardware.camera" android:required="false" />'),
              ("android.permission.RECORD_AUDIO", '    <uses-permission android:name="android.permission.RECORD_AUDIO" />'),
              ("android.permission.FLASHLIGHT", '    <uses-permission android:name="android.permission.FLASHLIGHT" />'),
              ("android.permission.MODIFY_AUDIO_SETTINGS", '    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />'),
          ]

          missing = [tag for needle, tag in entries if needle not in content]
          if missing:
              block = "\n".join(missing) + "\n"
              target = "<application"
              if target in content:
                  content = content.replace(target, block + target, 1)
                  manifest_path.write_text(content, encoding="utf-8")

          for line in manifest_path.read_text(encoding="utf-8").splitlines():
              if "permission" in line or "uses-feature" in line:
                  print(line)
          PY

      - name: Add native Android print bridge
        run: |
          MAIN=$(find artifacts/pos-royal/android/app/src/main/java -name MainActivity.java | head -n 1)
          PKG=$(grep -m1 '^package ' "$MAIN" | sed 's/package \(.*\);/\1/')
          cat > "$MAIN" <<EOF
          package $PKG;

          import android.Manifest;
          import android.content.pm.PackageManager;
          import android.graphics.Rect;
          import android.os.Build;
          import android.os.Bundle;
          import android.print.PrintAttributes;
          import android.print.PrintDocumentAdapter;
          import android.print.PrintManager;
          import android.webkit.JavascriptInterface;
          import android.webkit.WebView;
          import com.getcapacitor.BridgeActivity;
          import java.util.ArrayList;
          import java.util.List;

          public class MainActivity extends BridgeActivity {
              private boolean isDraggingHandle = false;

              @Override
              public void onBackPressed() {
                  if (isDraggingHandle) {
                      return;
                  }
                  super.onBackPressed();
              }

              @Override
              public void onCreate(Bundle savedInstanceState) {
                  super.onCreate(savedInstanceState);
                  WebView webView = getBridge().getWebView();
                  webView.addJavascriptInterface(new PrintBridge(), "AndroidPrint");

                  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                      if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                          requestPermissions(new String[]{Manifest.permission.CAMERA}, 1001);
                      }
                  }
              }

              public class PrintBridge {
                  @JavascriptInterface
                  public void setHandleDragging(boolean dragging) {
                      isDraggingHandle = dragging;
                  }

                  @JavascriptInterface
                  public void setGestureExclusion(final int left, final int top, final int right, final int bottom) {
                      runOnUiThread(new Runnable() {
                          @Override
                          public void run() {
                              if (Build.VERSION.SDK_INT >= 29) {
                                  List<Rect> rects = new ArrayList<>();
                                  rects.add(new Rect(left, top, right, bottom));
                                  getWindow().getDecorView().setSystemGestureExclusionRects(rects);
                              }
                          }
                      });
                  }

                  @JavascriptInterface
                  public String sendRaw(String host, int port, String dataBase64) {
                      try {
                          byte[] data = android.util.Base64.decode(dataBase64, android.util.Base64.DEFAULT);
                          java.net.Socket socket = new java.net.Socket();
                          socket.connect(new java.net.InetSocketAddress(host, port), 5000);
                          java.io.OutputStream out = socket.getOutputStream();
                          out.write(data);
                          out.flush();
                          socket.close();
                          return "ok";
                      } catch (Exception e) {
                          return "ERR: " + e.getMessage();
                      }
                  }

                  @JavascriptInterface
                  public void print() {
                      runOnUiThread(new Runnable() {
                          @Override
                          public void run() {
                              WebView wv = getBridge().getWebView();
                              PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                              String jobName = "Royal POS";
                              PrintDocumentAdapter adapter = wv.createPrintDocumentAdapter(jobName);
                              pm.print(jobName, adapter, new PrintAttributes.Builder().build());
                          }
                      });
                  }
              }
          }
          EOF
          cat "$MAIN"

      - name: Cache Android debug keystore
        uses: actions/cache@v4
        with:
          path: /home/runner/.android/debug.keystore
          key: royal-pos-android-debug-keystore-v1

      - name: Build Android APK (with retry on 429)
        working-directory: artifacts/pos-royal/android
        shell: bash
        run: |
          chmod +x gradlew
          python3 - <<'PY'
          from pathlib import Path
          props = Path("gradle.properties")
          lines = props.read_text(encoding="utf-8").splitlines() if props.exists() else []
          for entry in ("org.gradle.caching=true", "org.gradle.parallel=true"):
              if entry not in lines:
                  lines.append(entry)
          props.write_text("\n".join(lines) + "\n", encoding="utf-8")
          PY

          attempts=0
          max_attempts=4
          until ./gradlew assembleDebug --no-daemon --build-cache; do
            attempts=$((attempts + 1))
            if [ "$attempts" -ge "$max_attempts" ]; then
              echo "Gradle failed after $max_attempts attempts."
              exit 1
            fi
            sleep_sec=$((attempts * 60))
            echo "Attempt $attempts failed (possible 429 rate limit). Retrying in ${sleep_sec}s..."
            sleep "$sleep_sec"
          done

      - name: Upload APK artifact
        uses: actions/upload-artifact@v4
        with:
          name: Royal-POS-APK
          path: artifacts/pos-royal/android/app/build/outputs/apk/debug/app-debug.apk
