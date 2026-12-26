// ฐานข้อมูลความเอียงแกนหมุน (องศา เทียบกับระนาบวงโคจร) ค่าจาก NASA Planetary Fact Sheet
// ดาวนอกระบบส่วนใหญ่ยังวัดค่าไม่ได้ จึงไม่ใส่ เพิ่มเองได้ในรายการนี้
(function () {
  const TILTS = [
    [/\bmercury\b|ดาวพุธ/i, 0.03],
    [/\bvenus\b|ดาวศุกร์/i, 177.4],
    [/\bearth\b|^โลก( |$)/i, 23.4],
    [/\bmars\b|ดาวอังคาร/i, 25.2],
    [/\bjupiter\b|ดาวพฤหัส/i, 3.1],
    [/\bsaturn\b|ดาวเสาร์/i, 26.7],
    [/\buranus\b|ดาวยูเรนัส/i, 97.8],
    [/\bneptune\b|ดาวเนปจูน/i, 28.3],
    [/\bpluto\b|ดาวพลูโต/i, 122.5]
  ];
  window.getAxialTilt = function (p) {
    const hit = TILTS.find(([re]) => re.test(String(p?.name || "")) || re.test(String(p?.id || "")));
    return hit ? hit[1] : null;
  };
})();
