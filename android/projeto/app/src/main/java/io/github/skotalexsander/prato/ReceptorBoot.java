package io.github.skotalexsander.prato;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Reiniciar o celular apaga toda a fila do AlarmManager. Sem este receptor
 * os lembretes somem em silencio ate a pessoa abrir o app de novo — e ela
 * so descobre quando percebe que passou o dia sem ser avisada.
 */
public class ReceptorBoot extends BroadcastReceiver {

    @Override
    public void onReceive(Context ctx, Intent i) {
        if (i == null || i.getAction() == null) return;
        String acao = i.getAction();
        if (!Intent.ACTION_BOOT_COMPLETED.equals(acao)
                && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(acao)) return;

        PonteNotificacao.rearmarTudo(ctx.getApplicationContext());
    }
}
