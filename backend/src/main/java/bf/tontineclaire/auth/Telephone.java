package bf.tontineclaire.auth;

/** Normalise un numéro : chiffres seuls, indicatif +226 ajouté aux numéros burkinabè à 8 chiffres. */
public final class Telephone {
    private Telephone() {}

    public static String normaliser(String brut) {
        if (brut == null) return null;
        String c = brut.replaceAll("\\D", "");
        if (c.startsWith("00")) c = c.substring(2);
        if (c.length() == 8) c = "226" + c;
        return c.length() >= 10 && c.length() <= 15 ? c : null;
    }

    /** Numéro normalisé, lisible : « +226 70 11 22 33 ». */
    public static String afficher(String tel) {
        if (tel != null && tel.length() == 11 && tel.startsWith("226"))
            return "+226 " + tel.substring(3).replaceAll("(\\d{2})(?=\\d)", "$1 ");
        return "+" + tel;
    }
}
