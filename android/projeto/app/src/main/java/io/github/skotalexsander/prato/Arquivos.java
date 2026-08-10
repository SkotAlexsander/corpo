package io.github.skotalexsander.prato;

import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.Charset;

/**
 * Grava o backup na pasta Downloads.
 *
 * Dois caminhos porque o Android mudou de regra no meio:
 *   API 29+  MediaStore.Downloads — sem permissao nenhuma, e o arquivo
 *            aparece no Gerenciador de Arquivos como qualquer download.
 *   abaixo   arquivo direto na pasta publica, que ainda era permitido.
 *
 * Se os dois falharem, cai no diretorio proprio do app: menos visivel,
 * mas melhor que perder o backup em silencio.
 */
final class Arquivos {

    private Arquivos() {}

    static boolean salvarEmDownloads(Context ctx, String nome, String conteudo) {
        byte[] bytes = conteudo.getBytes(Charset.forName("UTF-8"));

        if (Build.VERSION.SDK_INT >= 29) {
            try {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, nome);
                v.put(MediaStore.Downloads.MIME_TYPE, "application/json");
                v.put(MediaStore.Downloads.IS_PENDING, 1);

                Uri destino = ctx.getContentResolver()
                        .insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (destino == null) return false;

                OutputStream saida = ctx.getContentResolver().openOutputStream(destino);
                if (saida == null) return false;
                saida.write(bytes);
                saida.close();

                v.clear();
                v.put(MediaStore.Downloads.IS_PENDING, 0);
                ctx.getContentResolver().update(destino, v, null, null);
                return true;
            } catch (Exception e) {
                android.util.Log.w("Prato", "MediaStore falhou, tentando arquivo direto", e);
            }
        }

        try {
            File pasta = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            if (pasta != null && (pasta.exists() || pasta.mkdirs())) {
                FileOutputStream f = new FileOutputStream(new File(pasta, nome));
                f.write(bytes);
                f.close();
                return true;
            }
        } catch (Exception e) {
            android.util.Log.w("Prato", "Downloads publico falhou, usando pasta do app", e);
        }

        try {
            File pasta = ctx.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (pasta == null) return false;
            FileOutputStream f = new FileOutputStream(new File(pasta, nome));
            f.write(bytes);
            f.close();
            return true;
        } catch (Exception e) {
            android.util.Log.e("Prato", "nao consegui salvar o backup", e);
            return false;
        }
    }
}
