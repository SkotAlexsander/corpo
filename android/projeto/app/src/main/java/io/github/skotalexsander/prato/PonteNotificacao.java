package io.github.skotalexsander.prato;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * A ponte entre a pagina e o Android.
 *
 * ── POR QUE ELA EXISTE ────────────────────────────────────────────────
 * O WebView do Android NAO implementa a Notification API da web. Dentro
 * dele, `window.Notification` e undefined. Empacotar o PWA num WebView sem
 * esta ponte PERDERIA os lembretes em vez de melhora-los — o app abriria,
 * a tela funcionaria, e o aviso de beber agua nunca chegaria.
 *
 * Com a ponte a troca fica invertida a favor: o AlarmManager dispara com o
 * app FECHADO ha dias, coisa que o navegador nunca garantiu.
 *
 * ── COMO A PAGINA USA ─────────────────────────────────────────────────
 *   if (window.AndroidPrato) {
 *       AndroidPrato.agendar('agua', quandoEmMs, 'Prato', texto);
 *   }
 *
 * Toda troca e por String e tipo primitivo: `@JavascriptInterface` so
 * atravessa esses. Objeto vai como JSON.
 */
public class PonteNotificacao {

    private final MainActivity tela;
    private final Context ctx;

    /** Os alarmes vivos, para reagendar depois de o celular reiniciar. */
    private static final String DISCO = "prato-alarmes";

    PonteNotificacao(MainActivity tela) {
        this.tela = tela;
        this.ctx = tela.getApplicationContext();
    }

    // ══════════════════════════════════════════════════════════════════
    //  O que a pagina pergunta
    // ══════════════════════════════════════════════════════════════════

    /** Deteccao de ambiente: a pagina usa isto para escolher o caminho. */
    @JavascriptInterface
    public boolean disponivel() { return true; }

    @JavascriptInterface
    public String versao() { return "1.4.0"; }

    @JavascriptInterface
    public boolean podeNotificar() {
        if (Build.VERSION.SDK_INT < 33) return true;
        return ctx.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
    }

    /** Leva o usuario para a tela de ajustes do proprio app. */
    @JavascriptInterface
    public void abrirAjustes() {
        try {
            Intent i = new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            i.putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
        } catch (Exception ignorado) { /* fabricante sem essa tela */ }
    }

    // ══════════════════════════════════════════════════════════════════
    //  Notificar
    // ══════════════════════════════════════════════════════════════════

    /** Mostra agora — usado pelo botao "testar" da tela de Metas. */
    @JavascriptInterface
    public void notificarAgora(String titulo, String texto, String canal) {
        Avisos.mostrar(ctx, titulo, texto, canal);
    }

    /**
     * Agenda para um instante em milissegundos epoch.
     *
     * `chave` identifica o alarme: agendar de novo com a mesma chave
     * SUBSTITUI o anterior, em vez de empilhar dois avisos. E o que
     * permite a pagina reagendar a vontade sem vazar alarme.
     */
    @JavascriptInterface
    public void agendar(String chave, double quandoMs, String titulo, String texto, String canal) {
        agendarGole(chave, quandoMs, titulo, texto, canal, 0);
    }

    /**
     * Agenda um COPO do plano de agua.
     *
     * `ml` maior que zero faz o aviso nascer com os botoes "Bebi" e
     * "Agora nao" — sem volume nao ha o que responder, e o aviso vira um
     * lembrete simples.
     */
    @JavascriptInterface
    public void agendarGole(String chave, double quandoMs, String titulo, String texto,
                            String canal, int ml) {
        long quando = (long) quandoMs;
        if (chave == null || chave.length() == 0) return;
        if (quando <= System.currentTimeMillis()) { cancelar(chave); return; }

        guardar(chave, quando, titulo, texto, canal, ml);
        armar(ctx, chave, quando, titulo, texto, canal, ml);
    }

    @JavascriptInterface
    public void cancelar(String chave) {
        if (chave == null) return;
        esquecer(chave);
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(intencao(ctx, chave, null, null, null, 0));
    }

    // ══════════════════════════════════════════════════════════════════
    //  Arquivo, bateria e camera
    // ══════════════════════════════════════════════════════════════════

    /** Grava o backup na pasta Downloads. Devolve false se nao conseguiu. */
    @JavascriptInterface
    public boolean salvarArquivo(String nome, String conteudo) {
        if (nome == null || conteudo == null) return false;
        return Arquivos.salvarEmDownloads(ctx, nome, conteudo);
    }

    /**
     * O app esta liberado da otimizacao de bateria?
     *
     * Este e o maior risco real de o lembrete falhar: fabricante agressivo
     * mata o processo e o AlarmManager nunca chega. Perguntar e barato;
     * descobrir depois de duas semanas sem aviso, nao.
     */
    @JavascriptInterface
    public boolean bateriaLiberada() {
        if (Build.VERSION.SDK_INT < 23) return true;
        try {
            android.os.PowerManager pm =
                    (android.os.PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            return pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
        } catch (Exception e) { return true; }
    }

    /** Abre o pedido de isencao. O usuario decide — o app so pergunta. */
    @JavascriptInterface
    public void pedirBateria() {
        if (Build.VERSION.SDK_INT < 23) return;
        try {
            Intent i = new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
            i.setData(android.net.Uri.parse("package:" + ctx.getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
        } catch (Exception e) {
            try {
                Intent i2 = new Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                i2.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(i2);
            } catch (Exception ignorado) { /* fabricante sem essa tela */ }
        }
    }

    /**
     * Abre a camera para ler um codigo de barras.
     *
     * ⚠️ E O UNICO CAMINHO DO APP QUE SAI DO APARELHO. Depois de ler o
     * EAN, consulta a Open Food Facts. A pagina chama isto so quando o
     * usuario liga o leitor — nada acontece sozinho.
     *
     * O resultado volta por `window.PratoScanner.resultado(json)`.
     */
    @JavascriptInterface
    public void escanear() {
        tela.abrirLeitor();
    }

    @JavascriptInterface
    public boolean temCamera() {
        return ctx.getPackageManager().hasSystemFeature(android.content.pm.PackageManager.FEATURE_CAMERA_ANY);
    }

    /** Repinta as barras do sistema quando a pagina troca de tema. */
    @JavascriptInterface
    public void tema(String nome) {
        tela.pintarBarras("claro".equals(nome));
    }

    // ══════════════════════════════════════════════════════════════════
    //  AlarmManager
    // ══════════════════════════════════════════════════════════════════

    static PendingIntent intencao(Context ctx, String chave, String titulo, String texto,
                                  String canal, int ml) {
        Intent i = new Intent(ctx, ReceptorAlarme.class);
        i.setAction("prato.alarme." + chave);       // action distinta = PendingIntent distinto
        i.putExtra("chave", chave);
        i.putExtra("titulo", titulo);
        i.putExtra("texto", texto);
        i.putExtra("canal", canal);
        i.putExtra("ml", ml);

        int bandeiras = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) bandeiras |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(ctx, chave.hashCode(), i, bandeiras);
    }

    /**
     * Alarme exato quando o sistema deixa; aproximado quando nao deixa.
     *
     * Alarme exato no Android 12+ exige SCHEDULE_EXACT_ALARM, que o usuario
     * precisa conceder a mao e que a Play Store restringe a despertadores.
     * Um lembrete de beber agua nao justifica esse atrito: o aproximado
     * pode atrasar alguns minutos dentro do Doze, e alguns minutos nao
     * mudam nada aqui. O que importa e que ele DISPARA com o app fechado.
     */
    static void armar(Context ctx, String chave, long quando, String titulo, String texto,
                      String canal, int ml) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent p = intencao(ctx, chave, titulo, texto, canal, ml);

        try {
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quando, p);
            } else if (Build.VERSION.SDK_INT >= 23) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quando, p);
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, quando, p);
            }
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quando, p);
        }
    }

    // ══════════════════════════════════════════════════════════════════
    //  Memoria dos alarmes (para o reinicio do celular)
    // ══════════════════════════════════════════════════════════════════

    private SharedPreferences disco() {
        return ctx.getSharedPreferences(DISCO, Context.MODE_PRIVATE);
    }

    private void guardar(String chave, long quando, String titulo, String texto, String canal, int ml) {
        try {
            JSONObject o = new JSONObject();
            o.put("chave", chave);
            o.put("quando", quando);
            o.put("titulo", titulo == null ? "Prato" : titulo);
            o.put("texto", texto == null ? "" : texto);
            o.put("canal", canal == null ? "agua" : canal);
            o.put("ml", ml);
            disco().edit().putString(chave, o.toString()).apply();
        } catch (Exception ignorado) { /* alarme sem memoria ainda dispara hoje */ }
    }

    private void esquecer(String chave) {
        disco().edit().remove(chave).apply();
    }

    /**
     * Rearma tudo que ficou guardado. Chamado depois do boot: reiniciar o
     * celular apaga a fila do AlarmManager, e sem isto os lembretes somem
     * em silencio ate a pessoa abrir o app de novo.
     */
    static void rearmarTudo(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(DISCO, Context.MODE_PRIVATE);
        long agora = System.currentTimeMillis();

        for (String chave : p.getAll().keySet()) {
            try {
                JSONObject o = new JSONObject(String.valueOf(p.getAll().get(chave)));
                long quando = o.optLong("quando", 0);
                if (quando <= agora) { p.edit().remove(chave).apply(); continue; }
                armar(ctx, chave, quando, o.optString("titulo"), o.optString("texto"),
                      o.optString("canal"), o.optInt("ml", 0));
            } catch (Exception ignorado) {
                p.edit().remove(chave).apply();
            }
        }
    }

    // ══════════════════════════════════════════════════════════════════
    //  Fila de respostas dos botoes
    // ══════════════════════════════════════════════════════════════════

    /**
     * O que o usuario respondeu nas notificacoes desde a ultima vez.
     *
     * JSON: [{chave, resposta:"bebi"|"pulei"|"treinei", ml, quando}]
     * A pagina drena isto na abertura e registra cada gole COM O HORARIO
     * DO TOQUE — quem confirmou as 10h e abriu o app as 18h tem o registro
     * no lugar certo do dia.
     */
    @JavascriptInterface
    public String respostas() {
        return ReceptorResposta.ler(ctx);
    }

    /** Chamado pela pagina DEPOIS de aplicar a fila, nunca antes. */
    @JavascriptInterface
    public void limparRespostas() {
        ReceptorResposta.limpar(ctx);
    }

    /** Usado pela pagina para conferir o que esta agendado (diagnostico). */
    @JavascriptInterface
    public String agendados() {
        JSONArray saida = new JSONArray();
        for (Object v : disco().getAll().values()) saida.put(String.valueOf(v));
        return saida.toString();
    }
}
