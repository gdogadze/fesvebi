import type { Municipality, PrismaClient } from "../src/generated/prisma/client";

/**
 * Every registered municipality of Georgia: 5 self-governing cities and 64 communities.
 * Names: https://regions.geostat.ge/regions/?lang=ka. That portal covers 64 of them; the five
 * in the occupied territories (აჟარა, ახალგორი, ერედვი, თიღვა, ქურთა) come from articles 156
 * and 164 of the Local Self-Government Code: https://matsne.gov.ge/ka/document/view/2244429.
 *
 * Other tables refer to the ids, so never change one, even when the name changes.
 */
export const municipalities: Municipality[] = [
  { id: "abasha", nameKa: "აბაშა" },
  { id: "adigeni", nameKa: "ადიგენი" },
  { id: "ambrolauri", nameKa: "ამბროლაური" },
  { id: "azhara", nameKa: "აჟარა" },
  { id: "aspindza", nameKa: "ასპინძა" },
  { id: "akhalgori", nameKa: "ახალგორი" },
  { id: "akhalkalaki", nameKa: "ახალქალაქი" },
  { id: "akhaltsikhe", nameKa: "ახალციხე" },
  { id: "akhmeta", nameKa: "ახმეტა" },
  { id: "batumi", nameKa: "ბათუმი" },
  { id: "baghdati", nameKa: "ბაღდათი" },
  { id: "bolnisi", nameKa: "ბოლნისი" },
  { id: "borjomi", nameKa: "ბორჯომი" },
  { id: "gardabani", nameKa: "გარდაბანი" },
  { id: "gori", nameKa: "გორი" },
  { id: "gurjaani", nameKa: "გურჯაანი" },
  { id: "dedoplistsqaro", nameKa: "დედოფლისწყარო" },
  { id: "dmanisi", nameKa: "დმანისი" },
  { id: "dusheti", nameKa: "დუშეთი" },
  { id: "eredvi", nameKa: "ერედვი" },
  { id: "vani", nameKa: "ვანი" },
  { id: "zestaponi", nameKa: "ზესტაფონი" },
  { id: "zugdidi", nameKa: "ზუგდიდი" },
  { id: "tbilisi", nameKa: "თბილისი" },
  { id: "tetritsqaro", nameKa: "თეთრიწყარო" },
  { id: "telavi", nameKa: "თელავი" },
  { id: "terjola", nameKa: "თერჯოლა" },
  { id: "tianeti", nameKa: "თიანეთი" },
  { id: "tighva", nameKa: "თიღვა" },
  { id: "kaspi", nameKa: "კასპი" },
  { id: "lagodekhi", nameKa: "ლაგოდეხი" },
  { id: "lanchkhuti", nameKa: "ლანჩხუთი" },
  { id: "lentekhi", nameKa: "ლენტეხი" },
  { id: "marneuli", nameKa: "მარნეული" },
  { id: "martvili", nameKa: "მარტვილი" },
  { id: "mestia", nameKa: "მესტია" },
  { id: "mtskheta", nameKa: "მცხეთა" },
  { id: "ninotsminda", nameKa: "ნინოწმინდა" },
  { id: "ozurgeti", nameKa: "ოზურგეთი" },
  { id: "oni", nameKa: "ონი" },
  { id: "rustavi", nameKa: "რუსთავი" },
  { id: "sagarejo", nameKa: "საგარეჯო" },
  { id: "samtredia", nameKa: "სამტრედია" },
  { id: "sachkhere", nameKa: "საჩხერე" },
  { id: "senaki", nameKa: "სენაკი" },
  { id: "sighnaghi", nameKa: "სიღნაღი" },
  { id: "tqibuli", nameKa: "ტყიბული" },
  { id: "poti", nameKa: "ფოთი" },
  { id: "kareli", nameKa: "ქარელი" },
  { id: "keda", nameKa: "ქედა" },
  { id: "kobuleti", nameKa: "ქობულეთი" },
  { id: "kutaisi", nameKa: "ქუთაისი" },
  { id: "kurta", nameKa: "ქურთა" },
  { id: "qazbegi", nameKa: "ყაზბეგი" },
  { id: "qvareli", nameKa: "ყვარელი" },
  { id: "shuakhevi", nameKa: "შუახევი" },
  { id: "chokhatauri", nameKa: "ჩოხატაური" },
  { id: "chkhorotsqu", nameKa: "ჩხოროწყუ" },
  { id: "tsageri", nameKa: "ცაგერი" },
  { id: "tsalenjikha", nameKa: "წალენჯიხა" },
  { id: "tsalka", nameKa: "წალკა" },
  { id: "tsqaltubo", nameKa: "წყალტუბო" },
  { id: "chiatura", nameKa: "ჭიათურა" },
  { id: "kharagauli", nameKa: "ხარაგაული" },
  { id: "khashuri", nameKa: "ხაშური" },
  { id: "khelvachauri", nameKa: "ხელვაჩაური" },
  { id: "khobi", nameKa: "ხობი" },
  { id: "khoni", nameKa: "ხონი" },
  { id: "khulo", nameKa: "ხულო" },
];

export async function seedMunicipalities(prisma: PrismaClient): Promise<void> {
  for (const { id, nameKa } of municipalities) {
    await prisma.municipality.upsert({
      where: { id },
      create: { id, nameKa },
      update: { nameKa },
    });
  }
}
