package bf.tontineclaire;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import bf.tontineclaire.auth.EnvoiSms;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ApiTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcClient db;
    @Autowired EnvoiSms sms;

    private String telephone() { return "7" + String.valueOf(Math.abs(UUID.randomUUID().getMostSignificantBits())).substring(0, 7); }
    private String gid() { return "g_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12); }
    private String evid() { return "ev_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12); }

    private String inscrire(String tel) throws Exception {
        mvc.perform(post("/api/auth/otp/inscription").contentType(MediaType.APPLICATION_JSON).content("{\"telephone\":\"" + tel + "\"}"))
            .andExpect(status().isOk());
        String r = mvc.perform(post("/api/auth/inscription").contentType(MediaType.APPLICATION_JSON)
                .content("{\"nom\":\"Awa\",\"telephone\":\"" + tel + "\",\"pin\":\"2580\",\"otp\":\"" + sms.dernierCode("226" + tel) + "\"}"))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return "Bearer " + json.readTree(r).get("jeton").asString();
    }

    private String evenements(String... lignes) { return "[" + String.join(",", lignes) + "]"; }
    private String ev(String id, String type, String donnees) {
        return "{\"id\":\"" + id + "\",\"type\":\"" + type + "\",\"date\":\"2026-12-17T08:00:00Z\",\"donnees\":" + donnees + "}";
    }

    @Test
    void parcoursComplet() throws Exception {
        String tel = telephone();
        String auth = inscrire(tel);
        String g = gid(); String e1 = evid(); String e2 = evid();
        String lot = evenements(ev(e1, "groupe_cree", "{\"nom\":\"Tontine du marché\",\"montant\":5000}"),
                                ev(e2, "membre_ajoute", "{\"membreId\":\"m_a\",\"nom\":\"Awa\"}"));

        mvc.perform(post("/api/groupes/" + g + "/evenements").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(lot))
            .andExpect(status().isOk()).andExpect(jsonPath("$.ajoutes").value(2));
        // Renvoi du même lot (coupure réseau) : rien n'est dupliqué.
        mvc.perform(post("/api/groupes/" + g + "/evenements").header("Authorization", auth).contentType(MediaType.APPLICATION_JSON).content(lot))
            .andExpect(jsonPath("$.ajoutes").value(0));

        mvc.perform(get("/api/groupes").header("Authorization", auth))
            .andExpect(jsonPath("$[0].nom").value("Tontine du marché")).andExpect(jsonPath("$[0].nbEvenements").value(2));
        mvc.perform(get("/api/groupes/" + g + "/evenements?apresSeq=0").header("Authorization", auth))
            .andExpect(jsonPath("$.length()").value(2)).andExpect(jsonPath("$[1].donnees.nom").value("Awa"));

        // Reconnexion sur un nouveau téléphone, numéro écrit autrement : le PIN ne suffit pas, un code SMS est envoyé.
        String connexion = "{\"telephone\":\"+226 " + tel + "\",\"pin\":\"2580\"";
        mvc.perform(post("/api/auth/connexion").contentType(MediaType.APPLICATION_JSON).content(connexion + "}"))
            .andExpect(status().isAccepted()).andExpect(jsonPath("$.otpRequis").value(true)).andExpect(jsonPath("$.jeton").doesNotExist());
        String appareil = json.readTree(mvc.perform(post("/api/auth/connexion").contentType(MediaType.APPLICATION_JSON)
                .content(connexion + ",\"otp\":\"" + sms.dernierCode("226" + tel) + "\"}"))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("appareil").asString();
        // Ce téléphone est désormais connu : numéro + PIN suffisent.
        mvc.perform(post("/api/auth/connexion").contentType(MediaType.APPLICATION_JSON).content(connexion + ",\"appareil\":\"" + appareil + "\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.jeton").exists());

        // Lien de consultation pour les membres.
        String jeton = json.readTree(mvc.perform(get("/api/groupes/" + g + "/lien").header("Authorization", auth))
            .andReturn().getResponse().getContentAsString()).get("jeton").asString();
        mvc.perform(get("/api/public/groupes/" + g + "/evenements?jeton=" + jeton)).andExpect(jsonPath("$.length()").value(2));
        mvc.perform(get("/api/public/groupes/" + g + "/evenements?jeton=faux")).andExpect(status().isNotFound());

        // Renouveler le lien coupe l'ancien.
        mvc.perform(post("/api/groupes/" + g + "/lien/renouveler").header("Authorization", auth)).andExpect(status().isOk());
        mvc.perform(get("/api/public/groupes/" + g + "/evenements?jeton=" + jeton)).andExpect(status().isNotFound());
    }

    @Test
    void unAutreTresorierNePeutNiLireNiEcrire() throws Exception {
        String a = inscrire(telephone()); String b = inscrire(telephone());
        String g = gid();
        mvc.perform(post("/api/groupes/" + g + "/evenements").header("Authorization", a).contentType(MediaType.APPLICATION_JSON)
            .content(evenements(ev(evid(), "groupe_cree", "{\"nom\":\"A\"}")))).andExpect(status().isOk());
        mvc.perform(post("/api/groupes/" + g + "/evenements").header("Authorization", b).contentType(MediaType.APPLICATION_JSON)
            .content(evenements(ev(evid(), "membre_ajoute", "{\"nom\":\"Intrus\"}")))).andExpect(status().isForbidden());
        mvc.perform(get("/api/groupes/" + g + "/evenements").header("Authorization", b)).andExpect(status().isForbidden());
        mvc.perform(get("/api/groupes/" + g + "/evenements")).andExpect(status().isUnauthorized());
    }

    @Test
    void evenementInvalideRefuse() throws Exception {
        String a = inscrire(telephone());
        mvc.perform(post("/api/groupes/" + gid() + "/evenements").header("Authorization", a).contentType(MediaType.APPLICATION_JSON)
            .content(evenements(ev(evid(), "virement_secret", "{}")))).andExpect(status().isBadRequest());
    }

    @Test
    void codePinBloqueApresCinqEchecs() throws Exception {
        String tel = telephone(); inscrire(tel);
        String faux = "{\"telephone\":\"" + tel + "\",\"pin\":\"9999\"}";
        for (int i = 0; i < 5; i++)
            mvc.perform(post("/api/auth/connexion").contentType(MediaType.APPLICATION_JSON).content(faux)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/connexion").contentType(MediaType.APPLICATION_JSON)
            .content("{\"telephone\":\"" + tel + "\",\"pin\":\"2580\"}")).andExpect(status().isTooManyRequests());
    }

    @Test
    void inscriptionRefuseCodeSimpleEtDoublon() throws Exception {
        String tel = telephone();
        mvc.perform(post("/api/auth/inscription").contentType(MediaType.APPLICATION_JSON)
            .content("{\"nom\":\"X\",\"telephone\":\"" + tel + "\",\"pin\":\"1234\"}")).andExpect(status().isBadRequest());
        inscrire(tel);
        mvc.perform(post("/api/auth/inscription").contentType(MediaType.APPLICATION_JSON)
            .content("{\"nom\":\"X\",\"telephone\":\"" + tel + "\",\"pin\":\"2580\",\"otp\":\"000000\"}")).andExpect(status().isConflict());
        mvc.perform(post("/api/auth/otp/inscription").contentType(MediaType.APPLICATION_JSON).content("{\"telephone\":\"" + tel + "\"}"))
            .andExpect(status().isConflict());
    }

    @Test
    void inscriptionExigeLeBonCodeSms() throws Exception {
        String tel = telephone();
        String corps = "{\"nom\":\"Awa\",\"telephone\":\"" + tel + "\",\"pin\":\"2580\"";
        // Sans code demandé, ou sans code du tout : refusé.
        mvc.perform(post("/api/auth/inscription").contentType(MediaType.APPLICATION_JSON).content(corps + "}")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/auth/inscription").contentType(MediaType.APPLICATION_JSON).content(corps + ",\"otp\":\"123456\"}"))
            .andExpect(status().isBadRequest());

        mvc.perform(post("/api/auth/otp/inscription").contentType(MediaType.APPLICATION_JSON).content("{\"telephone\":\"" + tel + "\"}"))
            .andExpect(status().isOk());
        // Redemander tout de suite : refusé (un SMS par minute).
        mvc.perform(post("/api/auth/otp/inscription").contentType(MediaType.APPLICATION_JSON).content("{\"telephone\":\"" + tel + "\"}"))
            .andExpect(status().isTooManyRequests());
        String bon = sms.dernierCode("226" + tel);
        String faux = bon.equals("111111") ? "222222" : "111111";
        mvc.perform(post("/api/auth/inscription").contentType(MediaType.APPLICATION_JSON).content(corps + ",\"otp\":\"" + faux + "\"}"))
            .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/inscription").contentType(MediaType.APPLICATION_JSON).content(corps + ",\"otp\":\"" + bon + "\"}"))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.appareil").exists());
        // Le code ne sert qu'une fois, et le compte existe désormais.
        mvc.perform(post("/api/auth/inscription").contentType(MediaType.APPLICATION_JSON).content(corps + ",\"otp\":\"" + bon + "\"}"))
            .andExpect(status().isConflict());
        // Aucun code en clair dans la base.
        assertThat(db.sql("select code_hash from codes_otp where telephone = ?").param("226" + tel).query(String.class).list())
            .isNotEmpty().noneMatch(h -> h.equals(bon));
    }

    @Test
    void codeSmsTombeApresCinqEssaisRates() throws Exception {
        String tel = telephone(); inscrire(tel);
        String corps = "{\"telephone\":\"" + tel + "\",\"pin\":\"2580\"";
        mvc.perform(post("/api/auth/connexion").contentType(MediaType.APPLICATION_JSON).content(corps + "}")).andExpect(status().isAccepted());
        String bon = sms.dernierCode("226" + tel);
        String faux = bon.equals("111111") ? "222222" : "111111";
        for (int i = 0; i < 5; i++)
            mvc.perform(post("/api/auth/connexion").contentType(MediaType.APPLICATION_JSON).content(corps + ",\"otp\":\"" + faux + "\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/connexion").contentType(MediaType.APPLICATION_JSON).content(corps + ",\"otp\":\"" + bon + "\"}"))
            .andExpect(status().isBadRequest());
        // Un faux jeton d'appareil ne dispense pas du code.
        mvc.perform(post("/api/auth/connexion").contentType(MediaType.APPLICATION_JSON).content(corps + ",\"appareil\":\"faux\"}"))
            .andExpect(status().isAccepted());
    }

    @Test
    void monCompteNomTelephonesEtDeconnexionPartout() throws Exception {
        String tel = telephone();
        mvc.perform(post("/api/auth/otp/inscription").contentType(MediaType.APPLICATION_JSON).content("{\"telephone\":\"" + tel + "\"}"));
        var r = json.readTree(mvc.perform(post("/api/auth/inscription").header("User-Agent", "Mozilla/5.0 (Linux; Android 14) Chrome/140")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"nom\":\"Awa\",\"telephone\":\"" + tel + "\",\"pin\":\"2580\",\"otp\":\"" + sms.dernierCode("226" + tel) + "\"}"))
            .andReturn().getResponse().getContentAsString());
        String ancien = "Bearer " + r.get("jeton").asString();
        String appareil = r.get("appareil").asString();

        // Changer son nom : nouveau jeton avec le nouveau nom.
        mvc.perform(put("/api/compte/nom").header("Authorization", ancien).contentType(MediaType.APPLICATION_JSON).content("{\"nom\":\"Awa Ouédraogo\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.utilisateur.nom").value("Awa Ouédraogo"));

        // Liste des téléphones : celui qui demande est marqué.
        mvc.perform(get("/api/compte/appareils").header("Authorization", ancien).header("X-Appareil", appareil))
            .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].nom").value("Android · Chrome"))
            .andExpect(jsonPath("$[0].actuel").value(true));

        Thread.sleep(1100); // le jeton coupé doit dater d'une seconde antérieure
        String nouveau = "Bearer " + json.readTree(mvc.perform(post("/api/compte/deconnecter-partout").header("Authorization", ancien))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("jeton").asString();
        mvc.perform(get("/api/groupes").header("Authorization", ancien)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/groupes").header("Authorization", nouveau)).andExpect(status().isOk());
        // L'ancien téléphone a été oublié : seul celui qui a tout coupé reste.
        String id = json.readTree(mvc.perform(get("/api/compte/appareils").header("Authorization", nouveau))
            .andExpect(jsonPath("$.length()").value(1)).andReturn().getResponse().getContentAsString()).get(0).get("id").asString();
        mvc.perform(delete("/api/compte/appareils/" + id).header("Authorization", nouveau)).andExpect(status().isOk());
        mvc.perform(get("/api/compte/appareils").header("Authorization", nouveau)).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void laBaseRefuseModificationEtSuppression() {
        assertThatThrownBy(() -> db.sql("update evenements set type = 'cotisation'").update()).hasMessageContaining("ni modifié ni effacé");
        assertThatThrownBy(() -> db.sql("delete from evenements").update()).hasMessageContaining("ni modifié ni effacé");
        assertThat(true).isTrue();
    }
}
