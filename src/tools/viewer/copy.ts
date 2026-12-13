import type { Locale } from "@/i18n/config";

type ViewerCopy = {
  title: string;
  seed: string;
  reset: string;
  compare: string;
  compareHelp: string;
  note: string;
  inspect: string;
  copy: string;
};

export const viewerCopy: Record<Locale, ViewerCopy> = {
  "en": {
    "title": "CS2 Skin Viewer",
    "seed": "Pattern seed",
    "reset": "Reset",
    "compare": "Compare",
    "compareHelp": "Change the finish or wear on the right and drag the divider.",
    "note": "Steam may reuse images across wear grades. Inspect in CS2 for the exact float and seed. Drag stickers to plan a layout here. CS2 uses default slots.",
    "inspect": "Inspect in CS2",
    "copy": "Copy inspect link"
  },
  "de": {
    "title": "CS2-Skin-Vorschau",
    "seed": "Muster-Seed",
    "reset": "Zurücksetzen",
    "compare": "Vergleichen",
    "compareHelp": "Ändere rechts Skin oder Abnutzung und verschiebe die Trennlinie.",
    "note": "Steam kann für mehrere Abnutzungsgrade dasselbe Bild anzeigen. Prüfe Float und Seed in CS2. Ziehe Sticker zur Vorschau auf das Bild. Im Spiel gelten die Standardpositionen.",
    "inspect": "In CS2 ansehen",
    "copy": "Vorschaulink kopieren"
  },
  "fr": {
    "title": "Aperçu des skins CS2",
    "seed": "Graine du motif",
    "reset": "Réinitialiser",
    "compare": "Comparer",
    "compareHelp": "Modifiez le skin ou l’usure à droite et faites glisser la séparation.",
    "note": "Steam peut afficher la même image pour plusieurs états. Vérifiez le float et le motif dans CS2. Déplacez les stickers pour tester une disposition. Le jeu utilise les positions par défaut.",
    "inspect": "Inspecter dans CS2",
    "copy": "Copier le lien d’inspection"
  },
  "es": {
    "title": "Visor de skins de CS2",
    "seed": "Semilla del patrón",
    "reset": "Restablecer",
    "compare": "Comparar",
    "compareHelp": "Cambia la skin o el desgaste a la derecha y arrastra el separador.",
    "note": "Steam puede repetir imágenes entre grados de desgaste. Comprueba el float y el patrón exactos en CS2. Arrastra las pegatinas para probar diseños. El juego usa las posiciones predeterminadas.",
    "inspect": "Inspeccionar en CS2",
    "copy": "Copiar enlace de inspección"
  },
  "pt": {
    "title": "Visualizador de skins do CS2",
    "seed": "Semente do padrão",
    "reset": "Redefinir",
    "compare": "Comparar",
    "compareHelp": "Mude a skin ou o desgaste à direita e arraste a divisória.",
    "note": "A Steam pode repetir imagens entre níveis de desgaste. Confira o float e o padrão exatos no CS2. Arraste os adesivos para testar combinações. O jogo usa as posições padrão.",
    "inspect": "Inspecionar no CS2",
    "copy": "Copiar link de inspeção"
  },
  "ru": {
    "title": "Просмотр скинов CS2",
    "seed": "Индекс узора",
    "reset": "Сбросить",
    "compare": "Сравнить",
    "compareHelp": "Измените скин или износ справа и перетащите разделитель.",
    "note": "Steam может показывать одно изображение для разных степеней износа. Точный износ и узор видны в CS2. Перетаскивайте наклейки для примерки. В игре используются стандартные позиции.",
    "inspect": "Осмотреть в CS2",
    "copy": "Скопировать ссылку на осмотр"
  },
  "uk": {
    "title": "Перегляд скінів CS2",
    "seed": "Індекс візерунка",
    "reset": "Скинути",
    "compare": "Порівняти",
    "compareHelp": "Змініть скін або знос праворуч і перетягніть роздільник.",
    "note": "Steam може показувати однакові зображення для різних ступенів зносу. Точний знос і візерунок видно в CS2. Перетягуйте наліпки для примірки. Гра використовує стандартні позиції.",
    "inspect": "Оглянути в CS2",
    "copy": "Скопіювати посилання на огляд"
  },
  "pl": {
    "title": "Podgląd skinów CS2",
    "seed": "Ziarno wzoru",
    "reset": "Resetuj",
    "compare": "Porównaj",
    "compareHelp": "Zmień skina lub zużycie po prawej i przeciągnij linię podziału.",
    "note": "Steam może powtarzać obraz dla różnych poziomów zużycia. Dokładny wzór i zużycie sprawdzisz w CS2. Przeciągnij naklejki, aby zaplanować układ. Gra używa domyślnych pozycji.",
    "inspect": "Obejrzyj w CS2",
    "copy": "Kopiuj link do podglądu"
  },
  "tr": {
    "title": "CS2 kaplama görüntüleyici",
    "seed": "Desen kodu",
    "reset": "Sıfırla",
    "compare": "Karşılaştır",
    "compareHelp": "Sağdaki kaplamayı veya aşınmayı değiştirip ayırıcıyı sürükleyin.",
    "note": "Steam farklı aşınma seviyeleri için aynı görseli kullanabilir. Tam aşınmayı ve deseni CS2’de inceleyin. Düzeni denemek için çıkartmaları sürükleyin. Oyun varsayılan konumları kullanır.",
    "inspect": "CS2’de incele",
    "copy": "İnceleme bağlantısını kopyala"
  },
  "zh": {
    "title": "CS2 皮肤预览器",
    "seed": "图案模板编号",
    "reset": "重置",
    "compare": "对比",
    "compareHelp": "更换右侧的皮肤或磨损等级，拖动分隔线进行对比。",
    "note": "Steam 的不同磨损等级可能共用同一张图片。请在 CS2 中查看具体磨损值和图案。拖动贴纸可预览布局，游戏内则使用默认位置。",
    "inspect": "在 CS2 中检视",
    "copy": "复制检视链接"
  },
  "he": {
    "title": "תצוגת סקינים ב־CS2",
    "seed": "מספר התבנית",
    "reset": "איפוס",
    "compare": "השוואה",
    "compareHelp": "שנו את הסקין או את הבלאי בצד ימין וגררו את הקו המפריד.",
    "note": "ייתכן ש־Steam יציג אותה תמונה לרמות בלאי שונות. בדקו את הבלאי והתבנית המדויקים ב־CS2. גררו מדבקות לתכנון המיקום. במשחק ייעשה שימוש במיקומי ברירת המחדל.",
    "inspect": "בדיקה ב־CS2",
    "copy": "העתקת קישור לבדיקה"
  },
  "ar": {
    "title": "معاينة سكنات CS2",
    "seed": "رقم النمط",
    "reset": "إعادة ضبط",
    "compare": "مقارنة",
    "compareHelp": "غيّر السكن أو التآكل على اليمين واسحب الخط الفاصل.",
    "note": "قد يعرض Steam الصورة نفسها لدرجات تآكل مختلفة. افحص التآكل والنمط بدقة في CS2. اسحب الملصقات لتجربة توزيعها. تستخدم اللعبة المواضع الافتراضية.",
    "inspect": "فحص في CS2",
    "copy": "نسخ رابط الفحص"
  },
  "bg": {
    "title": "Преглед на скинове в CS2",
    "seed": "Номер на шарката",
    "reset": "Нулиране",
    "compare": "Сравнение",
    "compareHelp": "Промени скина или износването вдясно и премести разделителя.",
    "note": "Steam може да използва една снимка за различни степени на износване. Провери точната стойност и шарката в CS2. Мести стикерите за проба. В играта се използват стандартните позиции.",
    "inspect": "Преглед в CS2",
    "copy": "Копирай връзката за преглед"
  },
  "fi": {
    "title": "CS2-skinien esikatselu",
    "seed": "Kuvion siemenluku",
    "reset": "Nollaa",
    "compare": "Vertaa",
    "compareHelp": "Vaihda skiniä tai kulumaa oikealla ja vedä jakajaa.",
    "note": "Steam voi käyttää samaa kuvaa eri kulumaluokissa. Tarkista tarkka kuluma ja kuvio CS2:ssa. Kokeile asettelua tarroja vetämällä. Peli käyttää oletuspaikkoja.",
    "inspect": "Tarkastele CS2:ssa",
    "copy": "Kopioi tarkastelulinkki"
  },
  "el": {
    "title": "Προεπισκόπηση skin CS2",
    "seed": "Αριθμός μοτίβου",
    "reset": "Επαναφορά",
    "compare": "Σύγκριση",
    "compareHelp": "Άλλαξε το skin ή τη φθορά δεξιά και σύρε τη διαχωριστική γραμμή.",
    "note": "Το Steam μπορεί να δείχνει την ίδια εικόνα για διαφορετικούς βαθμούς φθοράς. Έλεγξε την ακριβή φθορά και το μοτίβο στο CS2. Σύρε τα αυτοκόλλητα για δοκιμή. Το παιχνίδι χρησιμοποιεί τις προεπιλεγμένες θέσεις.",
    "inspect": "Επιθεώρηση στο CS2",
    "copy": "Αντιγραφή συνδέσμου επιθεώρησης"
  },
  "sv": {
    "title": "Förhandsvisa CS2-skins",
    "seed": "Mönsterfrö",
    "reset": "Återställ",
    "compare": "Jämför",
    "compareHelp": "Ändra skin eller slitage till höger och dra i avdelaren.",
    "note": "Steam kan visa samma bild för flera slitagegrader. Granska exakt slitage och mönster i CS2. Dra klistermärkena för att testa placeringen. Spelet använder standardplatserna.",
    "inspect": "Granska i CS2",
    "copy": "Kopiera granskningslänk"
  },
  "it": {
    "title": "Anteprima skin CS2",
    "seed": "Seme del motivo",
    "reset": "Ripristina",
    "compare": "Confronta",
    "compareHelp": "Cambia skin o usura a destra e trascina il divisore.",
    "note": "Steam può usare la stessa immagine per più livelli di usura. Verifica usura e motivo esatti in CS2. Trascina gli adesivi per provare la disposizione. Il gioco usa le posizioni predefinite.",
    "inspect": "Ispeziona in CS2",
    "copy": "Copia link di ispezione"
  },
  "nl": {
    "title": "CS2-skins bekijken",
    "seed": "Patroonnummer",
    "reset": "Herstellen",
    "compare": "Vergelijken",
    "compareHelp": "Wijzig rechts de skin of slijtage en versleep de scheidingslijn.",
    "note": "Steam kan dezelfde afbeelding tonen voor meerdere slijtagegraden. Bekijk de exacte slijtage en het patroon in CS2. Versleep stickers om de indeling te testen. De game gebruikt standaardposities.",
    "inspect": "Inspecteren in CS2",
    "copy": "Inspectielink kopiëren"
  },
  "cs": {
    "title": "Prohlížeč skinů CS2",
    "seed": "Číslo vzoru",
    "reset": "Obnovit",
    "compare": "Porovnat",
    "compareHelp": "Změň vpravo skin nebo opotřebení a přetáhni dělicí čáru.",
    "note": "Steam může zobrazit stejný obrázek pro různé stupně opotřebení. Přesné opotřebení a vzor zkontroluj v CS2. Přetahováním samolepek si vyzkoušej rozložení. Hra používá výchozí pozice.",
    "inspect": "Prohlédnout v CS2",
    "copy": "Kopírovat odkaz na prohlídku"
  },
  "ro": {
    "title": "Previzualizare skinuri CS2",
    "seed": "Codul modelului",
    "reset": "Resetează",
    "compare": "Compară",
    "compareHelp": "Schimbă skinul sau uzura din dreapta și trage de separator.",
    "note": "Steam poate folosi aceeași imagine pentru mai multe grade de uzură. Verifică uzura și modelul exact în CS2. Trage autocolantele pentru a testa aspectul. Jocul folosește pozițiile implicite.",
    "inspect": "Inspectează în CS2",
    "copy": "Copiază linkul de inspectare"
  },
  "da": {
    "title": "Forhåndsvis CS2-skins",
    "seed": "Mønsternummer",
    "reset": "Nulstil",
    "compare": "Sammenlign",
    "compareHelp": "Skift skin eller slid til højre, og træk i skillelinjen.",
    "note": "Steam kan vise samme billede ved flere slidgrader. Se det præcise slid og mønster i CS2. Træk klistermærkerne for at prøve placeringen. Spillet bruger standardplaceringerne.",
    "inspect": "Undersøg i CS2",
    "copy": "Kopiér inspektionslink"
  },
  "hu": {
    "title": "CS2-skinek előnézete",
    "seed": "Mintaazonosító",
    "reset": "Alaphelyzet",
    "compare": "Összehasonlítás",
    "compareHelp": "Módosítsd a jobb oldali skint vagy a kopást, és húzd el az elválasztót.",
    "note": "A Steam több kopási szinthez is használhatja ugyanazt a képet. A pontos kopást és mintát a CS2-ben ellenőrizheted. Húzd a matricákat a kívánt helyre. A játék az alapértelmezett helyeket használja.",
    "inspect": "Megtekintés a CS2-ben",
    "copy": "Vizsgálati hivatkozás másolása"
  }
};
