package io.github.skotalexsander.prato;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Recebe o toque nos botoes da notificacao.
 *
 * -- POR QUE UMA FILA, E NAO GRAVACAO DIRETA --------------------------
 * O historico do app vive no localStorage da WebView. O lado nativo nao
 * consegue escrever nele — e abrir o app so para gravar seria justamente
 * o oposto do que estes botoes existem para evitar.
 *
 * Entao a resposta e anotada aqui, COM O CARIMBO DE HORA DO TOQUE, e a
 * pagina drena a fila na proxima abertura. Quem tocou "Bebi" as 10h e
 * abriu o app as 18h tem o gole registrado as 10h, no lugar certo do dia.
 */
public class ReceptorResposta extends BroadcastReceiver {

    static final String FILA = "prato-respostas";
    private static final String CAMPO = "fila";

    @Override
    public void onReceive(Context ctx, Intent i) {
        if (i == null) return;
        Context app = ctx.getApplicationContext();

        String chave    = i.getStringExtra("chave");
        String resposta = i.getStringExtra("resposta");
        int ml          = i.getIntExtra("ml", 0);
        if (resposta == null) return;

        enfileirar(app, chave, resposta, ml, System.currentTimeMillis());

        // Fecha o aviso e devolve um retorno curto — sem isso o toque
        // parece nao ter feito nada, e a pessoa abre o app so para conferir.
        NotificationManager nm = (NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(Avisos.CANAL_AGUA.hashCode());
            nm.cancel(Avisos.CANAL_TREINO.hashCode());
        }

        if ("bebi".equals(resposta)) {
            Avisos.confirmar(app, "Anotado: " + ml + " ml", "agua");
        } else if ("treinei".equals(resposta)) {
            Avisos.confirmar(app, "Treino marcado como feito", "treino");
        } else {
            Avisos.confirmar(app, "Sem problema: esse volume entra nos proximos copos.", "agua");
        }
    }

    static void enfileirar(Context ctx, String chave, String resposta, int ml, long quando) {
        SharedPreferences p = ctx.getSharedPreferences(FILA, Context.MODE_PRIVATE);
        try {
            JSONArray fila = new JSONArray(p.getString(CAMPO, "[]"));
            JSONObject o = new JSONObject();
            o.put("chave", chave == null ? "" : chave);
            o.put("resposta", resposta);
            o.put("ml", ml);
            o.put("quando", quando);
            fila.put(o);

            // Teto de seguranca: se o app passar meses sem ser aberto, a
            // fila nao pode crescer sem limite dentro do SharedPreferences.
            while (fila.length() > 200) fila.remove(0);

            p.edit().putString(CAMPO, fila.toString()).apply();
        } catch (Exception ignorado) {
            /* a fila e conveniencia: falhar aqui nao pode derrubar o aviso */
        }
    }

    static String ler(Context ctx) {
        return ctx.getSharedPreferences(FILA, Context.MODE_PRIVATE).getString(CAMPO, "[]");
    }

    static void limpar(Context ctx) {
        ctx.getSharedPreferences(FILA, Context.MODE_PRIVATE).edit().remove(CAMPO).apply();
    }
}
