package io.github.skotalexsander.prato;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Consulta um codigo de barras na Open Food Facts.
 *
 * ⚠️ ESTA CLASSE E A UNICA COISA DO APP QUE FALA COM A INTERNET.
 * Ela so roda quando o usuario aponta a camera para um rotulo. Nenhuma
 * chamada acontece em segundo plano, no arranque, nem periodicamente.
 *
 * O que sai daqui: o numero do codigo de barras. Nada mais — nem o
 * historico, nem o peso, nem o nome do usuario.
 */
final class Alimentos {

    private static final String BASE =
            "https://world.openfoodfacts.org/api/v2/product/";

    private Alimentos() {}

    /** JSON com {ok, nome, marca, k, p, ca, g} ou {ok:false, motivo}. */
    static String consultar(String ean) {
        HttpURLConnection c = null;
        try {
            URL u = new URL(BASE + ean + ".json?fields=product_name,brands,nutriments");
            c = (HttpURLConnection) u.openConnection();
            c.setRequestProperty("User-Agent", "Prato/1.3 (app pessoal)");
            c.setConnectTimeout(8000);
            c.setReadTimeout(8000);

            if (c.getResponseCode() != 200) return erro("a consulta falhou (" + c.getResponseCode() + ")");

            BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"));
            StringBuilder sb = new StringBuilder();
            String linha;
            while ((linha = r.readLine()) != null) sb.append(linha);
            r.close();

            JSONObject raiz = new JSONObject(sb.toString());
            if (raiz.optInt("status", 0) != 1) return erro("produto nao encontrado nesta base");

            JSONObject prod = raiz.optJSONObject("product");
            if (prod == null) return erro("resposta sem produto");
            JSONObject nut = prod.optJSONObject("nutriments");
            if (nut == null) return erro("produto sem tabela nutricional");

            JSONObject saida = new JSONObject();
            saida.put("ok", true);
            saida.put("ean", ean);
            saida.put("nome", prod.optString("product_name", "").trim());
            saida.put("marca", prod.optString("brands", "").trim());

            // A base guarda por 100 g em "_100g". Sem esses campos o
            // produto existe mas nao serve — melhor dizer do que chutar.
            saida.put("k", nut.optDouble("energy-kcal_100g", -1));
            saida.put("p", nut.optDouble("proteins_100g", -1));
            saida.put("ca", nut.optDouble("carbohydrates_100g", -1));
            saida.put("g", nut.optDouble("fat_100g", -1));

            if (saida.optDouble("k", -1) < 0) return erro("o produto nao tem calorias por 100 g nesta base");
            return saida.toString();

        } catch (Exception e) {
            return erro("sem conexao ou base fora do ar");
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static String erro(String motivo) {
        try {
            JSONObject o = new JSONObject();
            o.put("ok", false);
            o.put("motivo", motivo);
            return o.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"motivo\":\"erro\"}";
        }
    }

    static void naoUsado(JSONArray a) { /* mantem o import honesto */ }
}
