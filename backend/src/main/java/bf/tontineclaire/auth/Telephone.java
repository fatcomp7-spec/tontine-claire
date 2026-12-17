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
}
