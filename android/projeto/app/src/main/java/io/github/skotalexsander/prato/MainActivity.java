package io.github.skotalexsander.prato;

import android.app.Activity;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.ConsoleMessage;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewAssetLoader;

/**
 * O Prato inteiro roda de dentro do pacote.
 *
 * Os arquivos sao servidos por WebViewAssetLoader em
 * https://appassets.androidplatform.net/assets/ — nao e a internet, e um
 * atalho que o proprio WebView intercepta antes de sair para a rede.
 *
 * Usar https (e nao file://) importa: sem ORIGEM SEGURA o Android nega
 * service worker e trata o localStorage como descartavel. Com file:// o
 * app abriria, e o historico do usuario sumiria sem aviso.
 */
public class MainActivity extends Activity {

    private static final String INICIO =
            "https://appassets.androidplatform.net/assets/index.html";

    private static final int PEDIDO_NOTIFICACAO = 8801;

    /** Os mesmos valores dos tokens do style.css. Divergir aqui deixa uma
     *  emenda de dois escuros diferentes entre a barra do sistema e a pagina. */
    private static final int ESCURO = 0xFF070D18;
    private static final int CLARO  = 0xFFEEF4FB;

    private WebView web;
    private PonteNotificacao ponte;

    @Override
    protected void onCreate(Bundle estadoSalvo) {
        super.onCreate(estadoSalvo);

        pintarBarras(false);

        web = new WebView(this);
        setContentView(web);

        WebSettings cfg = web.getSettings();
        cfg.setJavaScriptEnabled(true);
        cfg.setDomStorageEnabled(true);        // localStorage: e onde vive TODO o historico
        cfg.setDatabaseEnabled(true);
        cfg.setMediaPlaybackRequiresUserGesture(false);
        cfg.setSupportZoom(false);
        cfg.setBuiltInZoomControls(false);
        cfg.setTextZoom(100);                  // ignora a fonte gigante do sistema, que quebra o layout

        if (Build.VERSION.SDK_INT >= 26) web.setDefaultFocusHighlightEnabled(false);
        web.setBackgroundColor(ESCURO);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);

        final WebViewAssetLoader carregador = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest pedido) {
                return carregador.shouldInterceptRequest(pedido.getUrl());
            }

            /** Nada sai do app. Link externo, se algum dia existir, vai para
             *  o navegador em vez de abrir dentro da janela do Prato. */
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest pedido) {
                Uri u = pedido.getUrl();
                if (u != null && "appassets.androidplatform.net".equals(u.getHost())) return false;
                try {
                    startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, u));
                } catch (Exception ignorado) { /* sem navegador: nao faz nada */ }
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                android.util.Log.d("Prato", m.message() + "  (" + m.sourceId() + ":" + m.lineNumber() + ")");
                return true;
            }
            @Override
            public void onPermissionRequest(PermissionRequest pedido) {
                pedido.deny();     // o app nao usa camera nem microfone
            }
        });

        ponte = new PonteNotificacao(this);
        web.addJavascriptInterface(ponte, "AndroidPrato");

        pedirPermissaoDeNotificar();
        web.loadUrl(INICIO);
    }

    /**
     * A partir do Android 13 a permissao e pedida em tempo de execucao. Sem
     * ela o alarme dispara e a notificacao simplesmente nao aparece — falha
     * silenciosa, a pior categoria.
     */
    private void pedirPermissaoDeNotificar() {
        if (Build.VERSION.SDK_INT < 33) return;
        if (checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED) return;
        requestPermissions(new String[]{ android.Manifest.permission.POST_NOTIFICATIONS },
                           PEDIDO_NOTIFICACAO);
    }

    /** Chamado pela ponte quando a pagina troca de tema. */
    void pintarBarras(final boolean claro) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                int cor = claro ? CLARO : ESCURO;
                Window janela = getWindow();
                janela.setStatusBarColor(cor);
                janela.setNavigationBarColor(cor);
                if (web != null) web.setBackgroundColor(cor);

                // fundo claro pede icone escuro na barra, senao o icone some
                if (Build.VERSION.SDK_INT >= 23) {
                    View raiz = janela.getDecorView();
                    int f = raiz.getSystemUiVisibility();
                    if (claro) f |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    else       f &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    if (Build.VERSION.SDK_INT >= 26) {
                        if (claro) f |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                        else       f &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    }
                    raiz.setSystemUiVisibility(f);
                }
            }
        });
    }

    // ══════════════════════════════════════════════════════════════════
    //  Leitor de código de barras
    // ══════════════════════════════════════════════════════════════════

    private static final int PEDIDO_LEITOR = 8802;
    private static final int PEDIDO_CAMERA = 8803;

    /** Abre a câmera. Chamado pela ponte, nunca sozinho. */
    void abrirLeitor() {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                if (Build.VERSION.SDK_INT >= 23
                        && checkSelfPermission(android.Manifest.permission.CAMERA)
                           != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{ android.Manifest.permission.CAMERA }, PEDIDO_CAMERA);
                    return;
                }
                try {
                    com.journeyapps.barcodescanner.ScanOptions o = new com.journeyapps.barcodescanner.ScanOptions();
                    o.setDesiredBarcodeFormats(com.journeyapps.barcodescanner.ScanOptions.PRODUCT_CODE_TYPES);
                    o.setPrompt("Aponte para o código de barras do rótulo");
                    o.setBeepEnabled(true);
                    o.setOrientationLocked(false);

                    android.content.Intent i = o.createScanIntent(MainActivity.this);
                    startActivityForResult(i, PEDIDO_LEITOR);
                } catch (Exception e) {
                    responderLeitor("{\"ok\":false,\"motivo\":\"não consegui abrir a câmera\"}");
                }
            }
        });
    }

    @Override
    public void onRequestPermissionsResult(int pedido, String[] permissoes, int[] resultados) {
        super.onRequestPermissionsResult(pedido, permissoes, resultados);
        if (pedido != PEDIDO_CAMERA) return;
        if (resultados.length > 0 && resultados[0] == PackageManager.PERMISSION_GRANTED) abrirLeitor();
        else responderLeitor("{\"ok\":false,\"motivo\":\"a câmera não foi autorizada\"}");
    }

    @Override
    protected void onActivityResult(int pedido, int resultado, android.content.Intent dados) {
        super.onActivityResult(pedido, resultado, dados);
        if (pedido != PEDIDO_LEITOR) return;

        com.journeyapps.barcodescanner.ScanIntentResult r =
                com.journeyapps.barcodescanner.ScanIntentResult.parseActivityResult(resultado, dados);
        final String ean = (r == null) ? null : r.getContents();

        if (ean == null || ean.length() == 0) {
            responderLeitor("{\"ok\":false,\"motivo\":\"leitura cancelada\"}");
            return;
        }

        // A consulta é de rede: nunca na thread da interface, senão o app
        // congela por segundos e o Android mostra "não está respondendo".
        new Thread(new Runnable() {
            @Override public void run() {
                final String json = Alimentos.consultar(ean);
                runOnUiThread(new Runnable() {
                    @Override public void run() { responderLeitor(json); }
                });
            }
        }).start();
    }

    /** Devolve o resultado para a página. */
    private void responderLeitor(String json) {
        if (web == null) return;
        String seguro = json.replace("\\", "\\\\").replace("'", "\\'");
        web.evaluateJavascript(
            "window.PratoScanner && window.PratoScanner.resultado('" + seguro + "')", null);
    }

    /** Volta uma tela dentro do app antes de sair dele. */
    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.removeJavascriptInterface("AndroidPrato");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
