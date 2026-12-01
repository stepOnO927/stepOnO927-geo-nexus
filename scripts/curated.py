# -*- coding: utf-8 -*-
"""Hand-curated data layered on top of the machine-readable sources.

Everything here is either (a) a correction of an upstream error, (b) a Chinese
translation not present upstream, or (c) a game-design decision (difficulty).
Each category is documented in DATA_SOURCES.md.
"""

# (a) Chinese short-name corrections. Upstream mledoze `zho` has a few errors
# (e.g. Dominica given as 多米尼加, Traditional characters for North Macedonia).
ZH_NAME_OVERRIDE = {
    "DMA": "多米尼克", "DOM": "多米尼加", "MKD": "北马其顿", "MNG": "蒙古",
    "COD": "刚果（金）", "COG": "刚果（布）", "ARE": "阿联酋", "CAF": "中非",
    "BIH": "波黑", "FSM": "密克罗尼西亚联邦", "TUR": "土耳其", "VAT": "梵蒂冈",
}

# Extra accepted Chinese answers (in addition to upstream zho common/official
# and Natural Earth NAME_ZH).
ZH_ALIASES = {
    "USA": ["美利坚合众国", "美利坚"], "GBR": ["联合王国", "大不列颠", "英格兰"],
    "RUS": ["俄国", "俄罗斯联邦"], "KOR": ["南韩", "南朝鲜"], "PRK": ["北韩", "北朝鲜"],
    "COD": ["民主刚果", "刚果民主共和国", "刚果金", "扎伊尔"], "COG": ["刚果共和国", "刚果布", "刚果"],
    "ARE": ["阿拉伯联合酋长国"], "CAF": ["中非共和国"], "BIH": ["波斯尼亚和黑塞哥维那", "波斯尼亚"],
    "CZE": ["捷克共和国"], "NLD": ["尼德兰"], "CIV": ["象牙海岸"], "SWZ": ["史瓦帝尼", "埃斯瓦蒂尼"],
    "TLS": ["东帝汶民主共和国"], "MMR": ["缅甸联邦"], "CPV": ["佛得角共和国"], "VAT": ["梵蒂冈城国", "教廷"],
    "MNG": ["蒙古国"], "NZL": ["纽西兰"], "AUS": ["澳洲"], "THA": ["泰王国"], "LAO": ["寮国"],
    "SGP": ["星加坡"], "MYS": ["大马"], "IDN": ["印尼"], "PHL": ["菲律宾共和国"], "SAU": ["沙特"],
    "PNG": ["巴新"], "FSM": ["密克罗尼西亚"], "STP": ["圣多美"], "KNA": ["圣基茨"],
    "VCT": ["圣文森特"], "ATG": ["安提瓜"], "TTO": ["特立尼达"], "GNQ": ["赤道几内亚共和国"],
    "DEU": ["德意志"], "FRA": ["法兰西"], "ITA": ["义大利"], "ESP": ["西班牙王国"], "CHE": ["瑞士联邦"],
    "MKD": ["马其顿"], "BLR": ["白罗斯"], "MDA": ["摩尔达维亚"], "KGZ": ["吉尔吉斯"],
    "ZAF": ["南非共和国"], "EGY": ["埃及阿拉伯共和国"], "IRN": ["伊朗伊斯兰共和国"],
    "PSE": ["巴勒斯坦国"], "TZA": ["坦桑尼亚联合共和国"], "BHS": ["巴哈马国"],
    "DOM": ["多米尼加共和国"], "DMA": ["多米尼克国"], "SLB": ["所罗门"], "MHL": ["马绍尔"],
}

# Extra accepted English answers (normalised later). Two-letter codes are
# deliberately NOT accepted globally because they collide with words
# ("in", "no", "to", "is").
EN_ALIASES = {
    "USA": ["USA", "US", "America", "United States of America", "the States"],
    "GBR": ["UK", "Britain", "Great Britain", "England"], "ARE": ["UAE", "Emirates"],
    "COD": ["DRC", "DR Congo", "Democratic Republic of the Congo", "Congo Kinshasa", "Zaire"],
    "COG": ["Republic of the Congo", "Congo Brazzaville", "Congo"],
    "CAF": ["CAR"], "KOR": ["Korea", "Republic of Korea", "ROK", "S Korea"],
    "PRK": ["DPRK", "N Korea"], "CHN": ["PRC", "People's Republic of China"],
    "CIV": ["Cote d'Ivoire", "Côte d'Ivoire"], "CZE": ["Czech Republic", "Czech"],
    "MKD": ["Macedonia"], "SWZ": ["Swaziland"], "TLS": ["East Timor"], "MMR": ["Burma"],
    "CPV": ["Cabo Verde"], "TUR": ["Turkey", "Turkiye"], "VAT": ["Vatican", "Holy See"],
    "NLD": ["Holland", "The Netherlands"], "BIH": ["Bosnia"], "FSM": ["Micronesia", "Federated States of Micronesia"],
    "STP": ["Sao Tome", "Sao Tome and Principe"], "KNA": ["St Kitts and Nevis", "St Kitts"],
    "VCT": ["St Vincent and the Grenadines", "St Vincent"], "LCA": ["St Lucia"],
    "TTO": ["Trinidad"], "ATG": ["Antigua"], "PNG": ["PNG"], "BHS": ["The Bahamas"], "GMB": ["The Gambia"],
    "LAO": ["Lao PDR"], "BRN": ["Brunei Darussalam"], "RUS": ["Russian Federation"],
    "SYR": ["Syrian Arab Republic"], "IRN": ["Persia"], "MDA": ["Republic of Moldova"],
    "PSE": ["State of Palestine"], "DOM": ["Dominican Rep"], "GNB": ["Guinea Bissau"],
}

# (b) Capitals. role: "capital" (legal/constitutional), "seat" (seat of
# government / administrative), "other" (other official capital).
# Answers for any listed entry are accepted in Capital Protocol; the first
# entry is shown as the primary answer.
CAPITALS = {
 "AFG":[("Kabul","喀布尔")],"AGO":[("Luanda","罗安达")],"ALB":[("Tirana","地拉那")],
 "AND":[("Andorra la Vella","安道尔城")],"ARE":[("Abu Dhabi","阿布扎比")],"ARG":[("Buenos Aires","布宜诺斯艾利斯")],
 "ARM":[("Yerevan","埃里温")],"ATG":[("Saint John's","圣约翰")],"AUS":[("Canberra","堪培拉")],
 "AUT":[("Vienna","维也纳")],"AZE":[("Baku","巴库")],"BDI":[("Gitega","基特加"),("Bujumbura","布琼布拉","seat")],
 "BEL":[("Brussels","布鲁塞尔")],"BEN":[("Porto-Novo","波多诺伏"),("Cotonou","科托努","seat")],
 "BFA":[("Ouagadougou","瓦加杜古")],"BGD":[("Dhaka","达卡")],"BGR":[("Sofia","索菲亚")],
 "BHR":[("Manama","麦纳麦")],"BHS":[("Nassau","拿骚")],"BIH":[("Sarajevo","萨拉热窝")],
 "BLR":[("Minsk","明斯克")],"BLZ":[("Belmopan","贝尔莫潘")],"BOL":[("Sucre","苏克雷"),("La Paz","拉巴斯","seat")],
 "BRA":[("Brasília","巴西利亚")],"BRB":[("Bridgetown","布里奇顿")],"BRN":[("Bandar Seri Begawan","斯里巴加湾市")],
 "BTN":[("Thimphu","廷布")],"BWA":[("Gaborone","哈博罗内")],"CAF":[("Bangui","班吉")],
 "CAN":[("Ottawa","渥太华")],"CHE":[("Bern","伯尔尼")],"CHL":[("Santiago","圣地亚哥")],
 "CHN":[("Beijing","北京")],"CIV":[("Yamoussoukro","亚穆苏克罗"),("Abidjan","阿比让","seat")],
 "CMR":[("Yaoundé","雅温得")],"COD":[("Kinshasa","金沙萨")],"COG":[("Brazzaville","布拉柴维尔")],
 "COL":[("Bogotá","波哥大")],"COM":[("Moroni","莫罗尼")],"CPV":[("Praia","普拉亚")],
 "CRI":[("San José","圣何塞")],"CUB":[("Havana","哈瓦那")],"CYP":[("Nicosia","尼科西亚")],
 "CZE":[("Prague","布拉格")],"DEU":[("Berlin","柏林")],"DJI":[("Djibouti","吉布提市")],
 "DMA":[("Roseau","罗索")],"DNK":[("Copenhagen","哥本哈根")],"DOM":[("Santo Domingo","圣多明各")],
 "DZA":[("Algiers","阿尔及尔")],"ECU":[("Quito","基多")],"EGY":[("Cairo","开罗")],
 "ERI":[("Asmara","阿斯马拉")],"ESP":[("Madrid","马德里")],"EST":[("Tallinn","塔林")],
 "ETH":[("Addis Ababa","亚的斯亚贝巴")],"FIN":[("Helsinki","赫尔辛基")],"FJI":[("Suva","苏瓦")],
 "FRA":[("Paris","巴黎")],"FSM":[("Palikir","帕利基尔")],"GAB":[("Libreville","利伯维尔")],
 "GBR":[("London","伦敦")],"GEO":[("Tbilisi","第比利斯")],"GHA":[("Accra","阿克拉")],
 "GIN":[("Conakry","科纳克里")],"GMB":[("Banjul","班珠尔")],"GNB":[("Bissau","比绍")],
 "GNQ":[("Ciudad de la Paz","和平城"),("Malabo","马拉博","other")],"GRC":[("Athens","雅典")],
 "GRD":[("St. George's","圣乔治")],"GTM":[("Guatemala City","危地马拉城")],"GUY":[("Georgetown","乔治敦")],
 "HND":[("Tegucigalpa","特古西加尔巴")],"HRV":[("Zagreb","萨格勒布")],"HTI":[("Port-au-Prince","太子港")],
 "HUN":[("Budapest","布达佩斯")],"IDN":[("Jakarta","雅加达")],"IND":[("New Delhi","新德里")],
 "IRL":[("Dublin","都柏林")],"IRN":[("Tehran","德黑兰")],"IRQ":[("Baghdad","巴格达")],
 "ISL":[("Reykjavik","雷克雅未克")],"ISR":[("Jerusalem","耶路撒冷"),("Tel Aviv","特拉维夫","other")],
 "ITA":[("Rome","罗马")],"JAM":[("Kingston","金斯敦")],"JOR":[("Amman","安曼")],
 "JPN":[("Tokyo","东京")],"KAZ":[("Astana","阿斯塔纳")],"KEN":[("Nairobi","内罗毕")],
 "KGZ":[("Bishkek","比什凯克")],"KHM":[("Phnom Penh","金边")],"KIR":[("South Tarawa","南塔拉瓦"),("Tarawa","塔拉瓦","other")],
 "KNA":[("Basseterre","巴斯特尔")],"KOR":[("Seoul","首尔")],"KWT":[("Kuwait City","科威特城")],
 "LAO":[("Vientiane","万象")],"LBN":[("Beirut","贝鲁特")],"LBR":[("Monrovia","蒙罗维亚")],
 "LBY":[("Tripoli","的黎波里")],"LCA":[("Castries","卡斯特里")],"LIE":[("Vaduz","瓦杜兹")],
 "LKA":[("Sri Jayawardenepura Kotte","斯里贾亚瓦德纳普拉科特"),("Colombo","科伦坡","seat")],
 "LSO":[("Maseru","马塞卢")],"LTU":[("Vilnius","维尔纽斯")],"LUX":[("Luxembourg","卢森堡市")],
 "LVA":[("Riga","里加")],"MAR":[("Rabat","拉巴特")],"MCO":[("Monaco","摩纳哥")],
 "MDA":[("Chișinău","基希讷乌")],"MDG":[("Antananarivo","塔那那利佛")],"MDV":[("Malé","马累")],
 "MEX":[("Mexico City","墨西哥城")],"MHL":[("Majuro","马朱罗")],"MKD":[("Skopje","斯科普里")],
 "MLI":[("Bamako","巴马科")],"MLT":[("Valletta","瓦莱塔")],"MMR":[("Naypyidaw","内比都")],
 "MNE":[("Podgorica","波德戈里察")],"MNG":[("Ulaanbaatar","乌兰巴托")],"MOZ":[("Maputo","马普托")],
 "MRT":[("Nouakchott","努瓦克肖特")],"MUS":[("Port Louis","路易港")],"MWI":[("Lilongwe","利隆圭")],
 "MYS":[("Kuala Lumpur","吉隆坡"),("Putrajaya","布城","seat")],"NAM":[("Windhoek","温得和克")],
 "NER":[("Niamey","尼亚美")],"NGA":[("Abuja","阿布贾")],"NIC":[("Managua","马那瓜")],
 "NLD":[("Amsterdam","阿姆斯特丹"),("The Hague","海牙","seat")],"NOR":[("Oslo","奥斯陆")],
 "NPL":[("Kathmandu","加德满都")],"NRU":[("Yaren","亚伦")],"NZL":[("Wellington","惠灵顿")],
 "OMN":[("Muscat","马斯喀特")],"PAK":[("Islamabad","伊斯兰堡")],"PAN":[("Panama City","巴拿马城")],
 "PER":[("Lima","利马")],"PHL":[("Manila","马尼拉")],"PLW":[("Ngerulmud","恩吉鲁穆德")],
 "PNG":[("Port Moresby","莫尔斯比港")],"POL":[("Warsaw","华沙")],"PRK":[("Pyongyang","平壤")],
 "PRT":[("Lisbon","里斯本")],"PRY":[("Asunción","亚松森")],
 "PSE":[("East Jerusalem","东耶路撒冷"),("Ramallah","拉姆安拉","seat")],
 "QAT":[("Doha","多哈")],"ROU":[("Bucharest","布加勒斯特")],"RUS":[("Moscow","莫斯科")],
 "RWA":[("Kigali","基加利")],"SAU":[("Riyadh","利雅得")],"SDN":[("Khartoum","喀土穆")],
 "SEN":[("Dakar","达喀尔")],"SGP":[("Singapore","新加坡")],"SLB":[("Honiara","霍尼亚拉")],
 "SLE":[("Freetown","弗里敦")],"SLV":[("San Salvador","圣萨尔瓦多")],"SMR":[("City of San Marino","圣马力诺市")],
 "SOM":[("Mogadishu","摩加迪沙")],"SRB":[("Belgrade","贝尔格莱德")],"SSD":[("Juba","朱巴")],
 "STP":[("São Tomé","圣多美")],"SUR":[("Paramaribo","帕拉马里博")],"SVK":[("Bratislava","布拉迪斯拉发")],
 "SVN":[("Ljubljana","卢布尔雅那")],"SWE":[("Stockholm","斯德哥尔摩")],
 "SWZ":[("Mbabane","姆巴巴内"),("Lobamba","洛班巴","other")],"SYC":[("Victoria","维多利亚")],
 "SYR":[("Damascus","大马士革")],"TCD":[("N'Djamena","恩贾梅纳")],"TGO":[("Lomé","洛美")],
 "THA":[("Bangkok","曼谷")],"TJK":[("Dushanbe","杜尚别")],"TKM":[("Ashgabat","阿什哈巴德")],
 "TLS":[("Dili","帝力")],"TON":[("Nuku'alofa","努库阿洛法")],"TTO":[("Port of Spain","西班牙港")],
 "TUN":[("Tunis","突尼斯市")],"TUR":[("Ankara","安卡拉")],"TUV":[("Funafuti","富纳富提")],
 "TZA":[("Dodoma","多多马"),("Dar es Salaam","达累斯萨拉姆","seat")],"UGA":[("Kampala","坎帕拉")],
 "UKR":[("Kyiv","基辅")],"URY":[("Montevideo","蒙得维的亚")],"USA":[("Washington, D.C.","华盛顿")],
 "UZB":[("Tashkent","塔什干")],"VAT":[("Vatican City","梵蒂冈城")],"VCT":[("Kingstown","金斯敦")],
 "VEN":[("Caracas","加拉加斯")],"VNM":[("Hanoi","河内")],"VUT":[("Port Vila","维拉港")],
 "WSM":[("Apia","阿皮亚")],"YEM":[("Sana'a","萨那"),("Aden","亚丁","other")],
 "ZAF":[("Pretoria","比勒陀利亚"),("Cape Town","开普敦","other"),("Bloemfontein","布隆方丹","other")],
 "ZMB":[("Lusaka","卢萨卡")],"ZWE":[("Harare","哈拉雷")],
}
CAPITAL_ALIASES = {  # extra accepted spellings
 "Washington, D.C.":["Washington","Washington DC"],"Ulaanbaatar":["Ulan Bator"],"Kyiv":["Kiev"],
 "Naypyidaw":["Nay Pyi Taw","Naypyitaw"],"Sana'a":["Sanaa"],"Nuku'alofa":["Nukualofa"],
 "City of San Marino":["San Marino"],"Luxembourg":["Luxembourg City"],"Djibouti":["Djibouti City"],
 "Kuwait City":["Kuwait"],"Saint John's":["St John's","St. John's"],"St. George's":["Saint George's"],
 "Port of Spain":["Port-of-Spain"],"Reykjavik":["Reykjavík"],"Bogotá":["Bogota"],
 "Chișinău":["Chisinau","Kishinev"],"Brasília":["Brasilia"],"Yaoundé":["Yaounde"],
 "Lomé":["Lome"],"Malé":["Male"],"São Tomé":["Sao Tome"],"Asunción":["Asuncion"],
 "San José":["San Jose"],"Beijing":["Peking"],"Sri Jayawardenepura Kotte":["Kotte"],
 "Tunis":[],"Guatemala City":["Guatemala"],"Mexico City":["Ciudad de Mexico"],"Panama City":["Panama"],
 "Vatican City":["Vatican"],"Singapore":[],"Monaco":["Monaco-Ville"],"Andorra la Vella":["Andorra"],
}
# Chinese answers that are ambiguous between two countries' capitals
# (Kingston: JAM vs Kingstown: VCT both rendered 金斯敦 in common usage) are
# resolved by the question context, never by global matching.

# (c) Flag difficulty pools.
FLAG_L1 = "CHN USA JPN FRA DEU GBR ITA CAN BRA RUS KOR IND ESP MEX ARG CHE SWE GRC TUR ISR SAU NOR DNK JAM ZAF EGY NLD AUS".split()
FLAG_L2 = "CHL PRT FIN POL VNM MAR IRL AUT UKR CUB COL PER VEN PAK IRN IRQ THA PHL IDN MYS SGP NZL BEL HUN CZE ISL KEN NGA ETH PRK ARE QAT LBN NPL BGD LKA URY KAZ".split()
FLAG_L3 = "BEN LSO SUR DJI BLZ HRV SRB SVK SVN BIH ALB MKD MNE EST LVA LTU BLR MDA GEO ARM AZE BOL PRY ECU CRI PAN GTM HND SLV NIC DOM HTI BHS TTO BRB GHA SEN CMR CIV TZA UGA RWA ZWE ZMB AGO MOZ NAM BWA MDG TUN DZA LBY SDN SOM JOR SYR KWT OMN YEM AFG UZB MNG MMR KHM LAO BRN PNG FJI LUX MLT CYP AND MCO LIE SMR VAT ROU BGR".split()
SIMILAR_GROUPS = [
 ["ROU","TCD","AND","MDA"],["MCO","IDN","POL"],["IRL","CIV","ITA"],["AUS","NZL","FJI","TUV"],
 ["SVK","SVN","RUS","SRB"],["QAT","BHR"],["NLD","LUX","PRY","HRV"],["NOR","ISL","FIN","SWE","DNK"],
 ["SEN","MLI","GIN","CMR"],["BOL","GHA","LTU","ETH"],["COL","ECU","VEN"],["HND","NIC","SLV"],
 ["JOR","PSE","SDN","KWT","ARE"],["EGY","SYR","IRQ","YEM"],["HTI","LIE"],["LBR","USA","MYS"],
 ["NER","IND"],["JPN","BGD","PLW"],["GAB","SLE"],["AUT","LVA","LBN"],["HUN","BGR","IRN","TJK"],
 ["CHL","CUB","PRI"],["SSD","KEN"],["DZA","PAK","TUN","TUR"],["GNB","MLI"],["TGO","CPV"],["DOM","GEO"],
]
