package io.github.skotalexsander.prato;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Chega aqui na hora marcada, mesmo com o app fechado. Mostra o aviso e
 * apaga o alarme da memoria — quem decide o proximo e a pagina, na proxima
 * vez que o app abrir, porque so ela sabe se a meta ja foi batida.
 */
public class ReceptorAlarme extends BroadcastReceiver {

    @Override
    public void onReceive(Context ctx, Intent i) {
        if (i == null) return;

        String chave  = i.getStringExtra("chave");
        String titulo = i.getStringExtra("titulo");
        String texto  = i.getStringExtra("texto");
        String canal  = i.getStringExtra("canal");
        int ml        = i.getIntExtra("ml", 0);

        // `ml` maior que zero faz o aviso nascer com os botoes de resposta.
        Avisos.mostrar(ctx.getApplicationContext(), titulo, texto, canal, ml, chave);

        if (chave != null) {
            ctx.getApplicationContext()
               .getSharedPreferences("prato-alarmes", Context.MODE_PRIVATE)
               .edit().remove(chave).apply();
        }
    }
}
