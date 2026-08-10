package io.github.skotalexsander.prato;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * Monta e mostra a notificacao.
 *
 * Dois canais separados de proposito: no Android o usuario silencia canal
 * por canal. Quem quer o lembrete de treinar mas se irrita com o de agua
 * consegue desligar so um, sem perder o outro nem desinstalar o app.
 *
 * -- OS BOTOES ---------------------------------------------------------
 * O aviso de agua chega com "Bebi" e "Agora nao". Tocar em qualquer um
 * resolve a notificacao SEM abrir o app: o toque vai para o
 * ReceptorResposta, que anota numa fila. A pagina drena essa fila na
 * proxima abertura e registra o gole COM O HORARIO DO TOQUE, nao com o
 * horario em que o app foi aberto.
 *
 * "Agora nao" nao registra nada de proposito: o plano de goles e
 * recalculado a partir do que FALTA, entao o volume pulado reaparece
 * sozinho, redistribuido nos copos seguintes.
 */
final class Avisos {

    static final String CANAL_AGUA   = "prato-agua";
    static final String CANAL_TREINO = "prato-treino";

    private Avisos() {}

    static void garantirCanais(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel agua = new NotificationChannel(
                CANAL_AGUA, "Lembrete de beber agua", NotificationManager.IMPORTANCE_DEFAULT);
        agua.setDescription("Avisa na hora de tomar agua, dentro do horario que voce escolheu.");
        agua.enableVibration(true);

        NotificationChannel treino = new NotificationChannel(
                CANAL_TREINO, "Lembrete de treinar", NotificationManager.IMPORTANCE_DEFAULT);
        treino.setDescription("Avisa nos dias de treino, se voce ainda nao marcou como feito.");
        treino.enableVibration(true);

        nm.createNotificationChannel(agua);
        nm.createNotificationChannel(treino);
    }

    static boolean ehTreino(String canal) {
        return CANAL_TREINO.equals(canal) || "treino".equals(canal);
    }

    static void mostrar(Context ctx, String titulo, String texto, String canal) {
        mostrar(ctx, titulo, texto, canal, 0, null);
    }

    /**
     * @param ml    volume do copo; maior que zero acrescenta os botoes de resposta
     * @param chave identifica este aviso na fila de respostas
     */
    static void mostrar(Context ctx, String titulo, String texto, String canal, int ml, String chave) {
        garantirCanais(ctx);

        String id = ehTreino(canal) ? CANAL_TREINO : CANAL_AGUA;
        int codigo = id.hashCode();

        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) b = new Notification.Builder(ctx, id);
        else                             b = new Notification.Builder(ctx);

        b.setSmallIcon(android.R.drawable.ic_dialog_info)
         .setContentTitle(titulo == null || titulo.length() == 0 ? "Prato" : titulo)
         .setContentText(texto == null ? "" : texto)
         .setAutoCancel(true)
         .setContentIntent(abrirApp(ctx, codigo));

        if (texto != null && texto.length() > 40) {
            b.setStyle(new Notification.BigTextStyle().bigText(texto));
        }
        if (Build.VERSION.SDK_INT < 26) {
            b.setPriority(Notification.PRIORITY_DEFAULT);
            b.setDefaults(Notification.DEFAULT_VIBRATE);
        }

        if (ml > 0) {
            String marca = (chave == null) ? "gole" : chave;
            b.addAction(acao(ctx, "Bebi", marca, "bebi", ml, codigo * 31 + 1));
            b.addAction(acao(ctx, "Agora nao", marca, "pulei", ml, codigo * 31 + 2));
        }
        if (ehTreino(canal)) {
            b.addAction(acao(ctx, "Treinei", "treino", "treinei", 0, codigo * 31 + 3));
        }

        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.notify(codigo, b.build());
    }

    /** Aviso curto de confirmacao, que se apaga sozinho. */
    static void confirmar(Context ctx, String texto, String canal) {
        garantirCanais(ctx);
        String id = ehTreino(canal) ? CANAL_TREINO : CANAL_AGUA;

        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) b = new Notification.Builder(ctx, id);
        else                             b = new Notification.Builder(ctx);

        b.setSmallIcon(android.R.drawable.ic_dialog_info)
         .setContentTitle("Prato")
         .setContentText(texto)
         .setAutoCancel(true)
         .setContentIntent(abrirApp(ctx, id.hashCode()));

        // Some sozinho: confirmacao nao pode entulhar a barra de notificacao.
        if (Build.VERSION.SDK_INT >= 26) b.setTimeoutAfter(6000);
        else b.setPriority(Notification.PRIORITY_LOW);

        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.notify(id.hashCode(), b.build());
    }

    private static PendingIntent abrirApp(Context ctx, int codigo) {
        Intent abrir = new Intent(ctx, MainActivity.class);
        abrir.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(ctx, codigo, abrir, bandeiras());
    }

    private static Notification.Action acao(Context ctx, String rotulo, String chave,
                                            String resposta, int ml, int codigo) {
        Intent i = new Intent(ctx, ReceptorResposta.class);
        i.setAction("prato.resposta." + chave + "." + resposta);
        i.putExtra("chave", chave);
        i.putExtra("resposta", resposta);
        i.putExtra("ml", ml);
        PendingIntent p = PendingIntent.getBroadcast(ctx, codigo, i, bandeiras());

        if (Build.VERSION.SDK_INT >= 23) {
            return new Notification.Action.Builder((android.graphics.drawable.Icon) null, rotulo, p).build();
        }
        return new Notification.Action.Builder(0, rotulo, p).build();
    }

    private static int bandeiras() {
        int f = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) f |= PendingIntent.FLAG_IMMUTABLE;
        return f;
    }
}
