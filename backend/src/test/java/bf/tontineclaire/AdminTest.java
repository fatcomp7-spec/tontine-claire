package bf.tontineclaire;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import bf.tontineclaire.auth.EnvoiSms;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AdminTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired EnvoiSms sms;
    @Autowired JdbcClient db;
    /** Téléphones vérifiés pendant ces tests (jeton d'appareil par numéro). */
    private static final Map<String, String> APPAREILS = new ConcurrentHashMap<>();

    private JsonNode appel(MockHttpServletRequestBuilder r, String auth, String corps, int statut) throws Exception {
        if (auth != null) r.header("Authorization", auth);
        if (corps != null) r.contentType(MediaType.APPLICATION_JSON).content(corps);
        String s = mvc.perform(r).andExpect(status().is(statut)).andReturn().getResponse().getContentAsString();
        return s.isEmpty() ? null : json.readTree(s);
    }
    private JsonNode compte(String tel) throws Exception {
        // La base de test est gardée d'un lancement à l'autre : on oublie les anciens codes pour ne pas buter sur la limite d'envois.
        db.sql("delete from codes_otp where telephone = ?").param("226" + tel).update();
        var d = mvc.perform(post("/api/auth/otp/inscription").contentType(MediaType.APPLICATION_JSON).content("{\"telephone\":\"" + tel + "\"}"))
            .andReturn().getResponse();
        if (d.getStatus() == 409) return connecter(tel, "2580");
        var c = appel(post("/api/auth/inscription"), null, "{\"nom\":\"N" + tel + "\",\"telephone\":\"" + tel + "\",\"pin\":\"2580\",\"otp\":\""
            + sms.dernierCode("226" + tel) + "\"}", 201);
        APPAREILS.put(tel, c.get("appareil").asString());
        return c;
    }
    /** Connexion ; sur un téléphone pas encore vérifié, passe par le code SMS. */
    private JsonNode connecter(String tel, String pin) throws Exception {
        String corps = "{\"telephone\":\"" + tel + "\",\"pin\":\"" + pin + "\",\"appareil\":\"" + APPAREILS.getOrDefault(tel, "") + "\"";
        var r = mvc.perform(post("/api/auth/connexion").contentType(MediaType.APPLICATION_JSON).content(corps + "}")).andReturn().getResponse();
        if (r.getStatus() == 200) return json.readTree(r.getContentAsString());
        assertThat(r.getStatus()).isEqualTo(202);
        var c = appel(post("/api/auth/connexion"), null, corps + ",\"otp\":\"" + sms.dernierCode("226" + tel) + "\"}", 200);
        APPAREILS.put(tel, c.get("appareil").asString());
        return c;
    }
    private static String bearer(JsonNode c) { return "Bearer " + c.get("jeton").asString(); }
    private String tel() { return "7" + String.valueOf(Math.abs(UUID.randomUUID().getMostSignificantBits())).substring(0, 7); }
    private String id(String p) { return p + "_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12); }

    private String tontine(String auth, String gid) throws Exception {
        appel(post("/api/groupes/" + gid + "/evenements"), auth, "[" +
            "{\"id\":\"" + id("ev") + "\",\"type\":\"groupe_cree\",\"date\":\"2026-12-01T08:00:00Z\",\"donnees\":{\"nom\":\"Tontine " + gid + "\",\"montant\":5000,\"frequence\":\"mensuel\",\"debut\":\"2026-12-01\"}}," +
            "{\"id\":\"" + id("ev") + "\",\"type\":\"cotisation\",\"date\":\"2026-12-02T08:00:00Z\",\"donnees\":{\"cotisationId\":\"c1\",\"membreId\":\"m\",\"tour\":1,\"montant\":5000,\"mode\":\"orange\",\"ref\":\"REF-" + gid + "\"}}," +
            "{\"id\":\"" + id("ev") + "\",\"type\":\"tour_verse\",\"date\":\"2026-12-03T08:00:00Z\",\"donnees\":{\"tour\":1,\"montant\":5000,\"commission\":100,\"mode\":\"especes\",\"ref\":\"\"}}]", 200);
        return gid;
    }

    @Test
    void superAdminDesigneParSonNumero() throws Exception {
        var sa = compte("70000001");
        assertThat(sa.get("utilisateur").get("role").asString()).isEqualTo("super_admin");
        var t = compte(tel());
        assertThat(t.get("utilisateur").get("role").asString()).isEqualTo("tresorier");
        appel(get("/api/admin/tableau-de-bord"), bearer(t), null, 403);
        appel(get("/api/admin/tableau-de-bord"), null, null, 401);
    }

    /** Coopérative : 2 pesées dont 1 annulée (80 kg × 450 F gardés), 1 paiement de 20 000 F. */
    private String cooperative(String auth, String gid) throws Exception {
        appel(post("/api/groupes/" + gid + "/evenements"), auth, "[" +
            "{\"id\":\"" + id("ev") + "\",\"type\":\"groupe_cree\",\"date\":\"2026-12-01T08:00:00Z\",\"donnees\":{\"nom\":\"Coop " + gid + "\",\"genre\":\"cooperative\",\"produits\":[\"Sésame\"]}}," +
            "{\"id\":\"" + id("ev") + "\",\"type\":\"membre_ajoute\",\"date\":\"2026-12-01T08:01:00Z\",\"donnees\":{\"membreId\":\"p1\",\"nom\":\"Mariam\",\"tel\":\"\",\"village\":\"Réo\"}}," +
            "{\"id\":\"" + id("ev") + "\",\"type\":\"collecte\",\"date\":\"2026-12-02T08:00:00Z\",\"donnees\":{\"collecteId\":\"k1\",\"producteurId\":\"p1\",\"produit\":\"Sésame\",\"qualite\":\"A\",\"poidsKg\":80,\"prixKg\":450}}," +
            "{\"id\":\"" + id("ev") + "\",\"type\":\"collecte\",\"date\":\"2026-12-02T09:00:00Z\",\"donnees\":{\"collecteId\":\"k2\",\"producteurId\":\"p1\",\"produit\":\"Sésame\",\"qualite\":\"A\",\"poidsKg\":10,\"prixKg\":450}}," +
            "{\"id\":\"" + id("ev") + "\",\"type\":\"collecte_annulee\",\"date\":\"2026-12-02T10:00:00Z\",\"donnees\":{\"collecteId\":\"k2\",\"motif\":\"erreur de balance\"}}," +
            "{\"id\":\"" + id("ev") + "\",\"type\":\"paiement_producteur\",\"date\":\"2026-12-03T08:00:00Z\",\"donnees\":{\"paiementId\":\"pp1\",\"producteurId\":\"p1\",\"montant\":20000,\"mode\":\"especes\",\"ref\":\"\"}}]", 200);
        return gid;
    }

    @Test
    void tableauDeBordSepareCooperativesEtTontines() throws Exception {
        String sa = bearer(compte("70000001"));
        var t = compte(tel());
        var avant = appel(get("/api/admin/tableau-de-bord"), sa, null, 200);
        tontine(bearer(t), id("g"));
        String cid = cooperative(bearer(t), id("g"));
        var apres = appel(get("/api/admin/tableau-de-bord"), sa, null, 200);
        assertThat(apres.get("tontines").asLong() - avant.get("tontines").asLong()).isEqualTo(1);
        assertThat(apres.get("cooperatives").asLong() - avant.get("cooperatives").asLong()).isEqualTo(1);
        assertThat(apres.get("producteurs").asLong() - avant.get("producteurs").asLong()).isEqualTo(1);
        assertThat(apres.get("membres").asLong() - avant.get("membres").asLong()).isZero(); // le producteur n'est pas compté comme membre
        assertThat(apres.get("pesees").asLong() - avant.get("pesees").asLong()).isEqualTo(1); // la pesée annulée est exclue
        assertThat(apres.get("kgCollectes").asDouble() - avant.get("kgCollectes").asDouble()).isEqualTo(80);
        assertThat(apres.get("valeurCollectes").asDouble() - avant.get("valeurCollectes").asDouble()).isEqualTo(36000);
        assertThat(apres.get("payeProducteurs").asDouble() - avant.get("payeProducteurs").asDouble()).isEqualTo(20000);
        var top = apres.get("topCooperatives");
        assertThat(top.size()).isBetween(1, 5);
        for (var c : apres.get("topTontines")) assertThat(c.get("id").asString()).isNotEqualTo(cid);
    }

    @Test
    void tableauDeBordEtListes() throws Exception {
        String sa = bearer(compte("70000001"));
        var t = compte(tel());
        String gid = tontine(bearer(t), id("g"));
        var tdb = appel(get("/api/admin/tableau-de-bord"), sa, null, 200);
        assertThat(tdb.get("tontines").asLong()).isGreaterThanOrEqualTo(1);
        assertThat(tdb.get("totalCommissions").asDouble()).isGreaterThanOrEqualTo(100);
        assertThat(tdb.get("activite30j").size()).isEqualTo(30);
        var liste = appel(get("/api/admin/tontines?q=" + gid), sa, null, 200);
        assertThat(liste.get(0).get("totalCotise").asDouble()).isEqualTo(5000);
        assertThat(appel(get("/api/admin/tontines/" + gid), sa, null, 200).get("journal").size()).isEqualTo(3);
        assertThat(appel(get("/api/admin/utilisateurs?q=" + t.get("utilisateur").get("telephone").asString()), sa, null, 200).size()).isEqualTo(1);
        String csv = mvc.perform(get("/api/admin/export/tontines.csv").header("Authorization", sa)).andReturn().getResponse().getContentAsString();
        assertThat(csv).contains(gid);
        appel(get("/api/admin/anomalies"), sa, null, 200);
        appel(get("/api/admin/sante"), sa, null, 200);
    }

    @Test
    void commissionsVisiblesDansLeJournal() throws Exception {
        String sa = bearer(compte("70000001"));
        var t = compte(tel());
        String gid = tontine(bearer(t), id("g"));
        appel(put("/api/admin/tontines/" + gid + "/commission"), sa, "{\"mode\":\"pourcentage\",\"valeur\":2,\"base\":\"tour\",\"motif\":\"Frais de service\"}", 200);
        appel(put("/api/admin/tontines/" + gid + "/commission"), sa, "{\"mode\":\"pourcentage\",\"valeur\":50,\"base\":\"tour\"}", 400);
        // Le trésorier reçoit l'événement en synchronisant.
        var journal = appel(get("/api/groupes/" + gid + "/evenements"), bearer(t), null, 200);
        assertThat(journal.get(journal.size() - 1).get("type").asString()).isEqualTo("commission_fixee");
        assertThat(journal.get(journal.size() - 1).get("donnees").get("valeur").asDouble()).isEqualTo(2);
        // Un trésorier ne peut pas fixer lui-même une commission.
        appel(post("/api/groupes/" + gid + "/evenements"), bearer(t),
            "[{\"id\":\"" + id("ev") + "\",\"type\":\"commission_fixee\",\"date\":\"2026-12-01T08:00:00Z\",\"donnees\":{\"mode\":\"fixe\",\"valeur\":0}}]", 400);
        // Commission par défaut appliquée aux nouvelles tontines.
        appel(put("/api/admin/commissions/defaut"), sa, "{\"mode\":\"fixe\",\"valeur\":250,\"base\":\"cotisation\"}", 200);
        String g2 = tontine(bearer(t), id("g"));
        var j2 = appel(get("/api/groupes/" + g2 + "/evenements"), bearer(t), null, 200);
        assertThat(j2.toString()).contains("commission_fixee").contains("250");
        appel(put("/api/admin/commissions/defaut"), sa, "{\"mode\":\"aucune\",\"valeur\":0,\"base\":\"tour\"}", 200);
        assertThat(appel(get("/api/admin/commissions/rapport"), sa, null, 200).get("parTontine").size()).isGreaterThan(0);
    }

    @Test
    void suspensionsEtCodeOublie() throws Exception {
        String sa = bearer(compte("70000001"));
        var t = compte(tel());
        String uid = t.get("utilisateur").get("id").asString();
        String gid = tontine(bearer(t), id("g"));

        appel(post("/api/admin/tontines/" + gid + "/suspendre"), sa, "{\"motif\":\"Litige\"}", 200);
        appel(post("/api/groupes/" + gid + "/evenements"), bearer(t),
            "[{\"id\":\"" + id("ev") + "\",\"type\":\"membre_ajoute\",\"date\":\"2026-12-01T08:00:00Z\",\"donnees\":{\"nom\":\"X\"}}]", 423);
        appel(post("/api/admin/tontines/" + gid + "/reactiver"), sa, null, 200);

        appel(post("/api/admin/utilisateurs/" + uid + "/suspendre"), sa, "{}", 200);
        appel(get("/api/groupes"), bearer(t), null, 401); // effet immédiat, même avec un jeton valide
        appel(post("/api/auth/connexion"), null, "{\"telephone\":\"" + t.get("utilisateur").get("telephone").asString() + "\",\"pin\":\"2580\"}", 403);
        appel(post("/api/admin/utilisateurs/" + uid + "/reactiver"), sa, null, 200);

        String pin = appel(post("/api/admin/utilisateurs/" + uid + "/reinitialiser-pin"), sa, null, 200).get("pinTemporaire").asString();
        String tel8 = t.get("utilisateur").get("telephone").asString().substring(3);
        var c = connecter(tel8, pin);
        assertThat(c.get("utilisateur").get("doitChangerPin").asBoolean()).isTrue();
        appel(post("/api/compte/pin"), bearer(c), "{\"pin\":\"8642\"}", 200);

        // Transfert à un autre trésorier : visible dans l'historique.
        var autre = compte(tel());
        appel(post("/api/admin/tontines/" + gid + "/transferer"), sa, "{\"telephone\":\"" + autre.get("utilisateur").get("telephone").asString() + "\"}", 200);
        appel(get("/api/groupes/" + gid + "/evenements"), bearer(autre), null, 200);
        appel(get("/api/groupes/" + gid + "/evenements"), bearer(c), null, 403);

        var audit = appel(get("/api/admin/audit"), sa, null, 200);
        assertThat(audit.toString()).contains("tontine_suspendue").contains("pin_reinitialise").contains("tontine_transferee");
    }

    @Test
    void adminSupportNePeutPasToucherAuxCommissions() throws Exception {
        String sa = bearer(compte("70000001"));
        var support = compte(tel());
        appel(post("/api/admin/utilisateurs/" + support.get("utilisateur").get("id").asString() + "/role"), sa, "{\"role\":\"admin\"}", 200);
        String s = bearer(support);
        appel(get("/api/admin/tableau-de-bord"), s, null, 200);
        appel(put("/api/admin/commissions/defaut"), s, "{\"mode\":\"fixe\",\"valeur\":1,\"base\":\"tour\"}", 403);
    }

    @Test
    void maintenanceEtAnnonce() throws Exception {
        String sa = bearer(compte("70000001"));
        var t = compte(tel());
        appel(put("/api/admin/parametres"), sa, "{\"annonce\":\"Mise à jour ce soir\",\"maintenance\":true}", 200);
        assertThat(appel(get("/api/public/infos"), null, null, 200).get("annonce").asString()).isEqualTo("Mise à jour ce soir");
        appel(post("/api/groupes/" + id("g") + "/evenements"), bearer(t),
            "[{\"id\":\"" + id("ev") + "\",\"type\":\"groupe_cree\",\"date\":\"2026-12-01T08:00:00Z\",\"donnees\":{\"nom\":\"X\"}}]", 503);
        appel(put("/api/admin/parametres"), sa, "{\"annonce\":\"\",\"maintenance\":false}", 200);
    }

    @Test
    void manqueAuControleDeCaisseSignale() throws Exception {
        String sa = bearer(compte("70000001"));
        String t = bearer(compte(tel()));
        String juste = tontine(t, id("g")), manque = tontine(t, id("g"));
        String k = "{\"id\":\"%s\",\"type\":\"controle_caisse\",\"date\":\"2026-12-04T08:00:00Z\",\"donnees\":{\"controleId\":\"k\",\"compte\":%d,\"attendu\":5000,\"notes\":\"devant Awa\"}}";
        appel(post("/api/groupes/" + juste + "/evenements"), t, "[" + k.formatted(id("ev"), 5000) + "]", 200);
        appel(post("/api/groupes/" + manque + "/evenements"), t, "[" + k.formatted(id("ev"), 3000) + "]", 200);
        var a = appel(get("/api/admin/anomalies"), sa, null, 200).get("manquesCaisse").toString();
        assertThat(a).contains(manque).doesNotContain(juste);
        // Un contrôle juste plus récent efface l'alerte (seul le dernier compte).
        appel(post("/api/groupes/" + manque + "/evenements"), t, "[" + k.formatted(id("ev"), 5000) + "]", 200);
        assertThat(appel(get("/api/admin/anomalies"), sa, null, 200).get("manquesCaisse").toString()).doesNotContain(manque);
    }
}
