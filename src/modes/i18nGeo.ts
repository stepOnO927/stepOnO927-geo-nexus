export const SUB_ZH: Record<string, string> = {
  "Australia and New Zealand": "澳大利亚和新西兰", Caribbean: "加勒比地区", "Central America": "中美洲", "Central Asia": "中亚",
  "Central Europe": "中欧", "Eastern Africa": "东非", "Eastern Asia": "东亚", "Eastern Europe": "东欧", Melanesia: "美拉尼西亚",
  Micronesia: "密克罗尼西亚", "Middle Africa": "中部非洲", "North America": "北美洲", "Northern Africa": "北非",
  "Northern Europe": "北欧", Polynesia: "波利尼西亚", "South America": "南美洲", "South-Eastern Asia": "东南亚",
  "Southeast Europe": "东南欧", "Southern Africa": "南部非洲", "Southern Asia": "南亚", "Southern Europe": "南欧",
  "Western Africa": "西非", "Western Asia": "西亚", "Western Europe": "西欧",
};
export const LANG_ZH: Record<string, string> = {
  English: "英语", French: "法语", Arabic: "阿拉伯语", Spanish: "西班牙语", Portuguese: "葡萄牙语", Russian: "俄语", German: "德语",
  Tswana: "茨瓦纳语", Italian: "意大利语", Swahili: "斯瓦希里语", "Guaraní": "瓜拉尼语", Dutch: "荷兰语", Malay: "马来语", Tamil: "泰米尔语",
  Turkmen: "土库曼语", Croatian: "克罗地亚语", Serbian: "塞尔维亚语", Aymara: "艾马拉语", Quechua: "克丘亚语", Chinese: "汉语",
  Kikongo: "刚果语", Lingala: "林加拉语", Greek: "希腊语", Turkish: "土耳其语", Slovak: "斯洛伐克语", Swedish: "瑞典语", Korean: "朝鲜语/韩语",
  Sotho: "索托语", Chewa: "齐切瓦语", Afrikaans: "阿非利卡语", Swazi: "斯威士语", Dari: "达里语", Pashto: "普什图语", Albanian: "阿尔巴尼亚语",
  Catalan: "加泰罗尼亚语", Armenian: "亚美尼亚语", Azerbaijani: "阿塞拜疆语", Bengali: "孟加拉语", Bulgarian: "保加利亚语", Bosnian: "波斯尼亚语",
  Belarusian: "白俄罗斯语", Dzongkha: "宗卡语", Romansh: "罗曼什语", "Swiss German": "瑞士德语", Czech: "捷克语", Danish: "丹麦语",
  Tigrinya: "提格利尼亚语", Estonian: "爱沙尼亚语", Amharic: "阿姆哈拉语", Finnish: "芬兰语", Georgian: "格鲁吉亚语", "Haitian Creole": "海地克里奥尔语",
  Hungarian: "匈牙利语", Indonesian: "印尼语", Hindi: "印地语", Irish: "爱尔兰语", "Persian (Farsi)": "波斯语", Icelandic: "冰岛语", Hebrew: "希伯来语",
  Japanese: "日语", Kazakh: "哈萨克语", Kyrgyz: "吉尔吉斯语", Khmer: "高棉语", Lao: "老挝语", Sinhala: "僧伽罗语", Lithuanian: "立陶宛语",
  Luxembourgish: "卢森堡语", Latvian: "拉脱维亚语", Berber: "柏柏尔语", Malagasy: "马达加斯加语", Maldivian: "迪维希语", Macedonian: "马其顿语",
  Maltese: "马耳他语", Burmese: "缅甸语", Montenegrin: "黑山语", Mongolian: "蒙古语", "Norwegian Bokmål": "挪威语（书面）", "Norwegian Nynorsk": "挪威语（新挪威语）",
  Nepali: "尼泊尔语", "Māori": "毛利语", Urdu: "乌尔都语", Filipino: "菲律宾语", Polish: "波兰语", Romanian: "罗马尼亚语", Kinyarwanda: "卢旺达语",
  Somali: "索马里语", Slovene: "斯洛文尼亚语", Thai: "泰语", Tajik: "塔吉克语", Tetum: "德顿语", Tongan: "汤加语", Ukrainian: "乌克兰语",
  Uzbek: "乌兹别克语", Latin: "拉丁语", Vietnamese: "越南语", Samoan: "萨摩亚语", Zulu: "祖鲁语", Xhosa: "科萨语", Shona: "绍纳语",
  Kirundi: "基隆迪语", Moldavian: "摩尔多瓦语", Sorani: "索拉尼库尔德语", Aramaic: "阿拉姆语", Fijian: "斐济语", "Tok Pisin": "托克皮辛语",
  Bislama: "比斯拉马语", Sami: "萨米语", Comorian: "科摩罗语", Sango: "桑戈语", Gilbertese: "吉尔伯特语", Marshallese: "马绍尔语",
  Palauan: "帕劳语", Tuvaluan: "图瓦卢语", Nauru: "瑙鲁语", Tsonga: "聪加语", Venda: "文达语",
};
export const subName = (s: string, lang: "zh" | "en") => (lang === "zh" ? SUB_ZH[s] || s : s);
export const langName = (s: string, lang: "zh" | "en") => (lang === "zh" ? LANG_ZH[s] || s : s);
