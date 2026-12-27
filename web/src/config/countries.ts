/**
 * Where real money can be played. Divisions 4, 3 and 2 are open everywhere.
 *
 * closed  Etherfuse's bond tokens are not offered to US persons (SEC filing of 23 May 2025,
 *         sec.gov/files/etherfuse-brogan-law-052325.pdf, read 27 December 2026).
 *         Countries under broad sanctions are closed as well, as a precaution.
 * noUsdy  Ondo offers USDY there only to qualified or professional investors, or not at all
 *         (docs.ondo.finance, "Important Notes", read 27 December 2026).
 *
 * Etherfuse's own country list must be checked line by line before real money opens.
 */
export type Rule = "open" | "noUsdy" | "closed";

const CLOSED = "US PR GU VI AS MP UM CU IR KP SY RU BY".split(" ");
const NO_USDY = "CA GB CH AT BE BG HR CY CZ DK EE FI FR DE GR HU IS IE IT LV LI LT LU MT NL NO PL PT RO SK SI ES SE".split(" ");

const CODES =
  "AF AL DZ AS AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI KH CM CA CV CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GU GT GN GW GY HT HN HK HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG MK MP NO OM PK PW PS PA PG PY PE PH PL PT PR QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VA VE VI VN YE ZM ZW".split(" ");

export const ruleFor = (code: string): Rule => (CLOSED.includes(code) ? "closed" : NO_USDY.includes(code) ? "noUsdy" : "open");
export function countries(): [string, string][] {
  const names = new Intl.DisplayNames(["en"], { type: "region" });
  return CODES.map((c): [string, string] => [c, names.of(c) ?? c]).sort((a, b) => a[1].localeCompare(b[1]));
}
