// ============================================================
//  GALLARZO LLC — Rent Receipt Generator  v10.0
//  Google Apps Script
//
//  v10.0
//  - Next month's rent comes from the "Rent Increase Tracker" tab when a
//    new rent takes effect that month (December receipts show January's rent).
//  - Units marked "Vacant" get a PROPERTY VACANT page, saved in the
//    "vacant months" folder. They are not added to the All_Receipts PDF.
// ============================================================

var DRIVE_ROOT_FOLDER_URL = "https://drive.google.com/drive/u/0/folders/1GmWU8SfqFVV8zG5PQg7jWf-p0BowPK0L";

var SKIP_SHEETS = [
  "BOOK", "EXPENSES", "EXPENSES DETAIL", "PROFIT AND LOSS",
  "Contrators Total", "Payment Methods", "Payments Made", "Collected Payments"
];

// Tab that holds next year's rents. Columns are found by their header text
// ("Property Address", "Tenant Name", "Current Rent", "New Rent ($)",
// "New Rent Effective Date", "Notice Sent?"), so they can be moved.
var RENT_TRACKER_SHEET = "Rent Increase Tracker";

// Folder (inside the main receipts folder) for the PROPERTY VACANT pages.
var VACANT_FOLDER_NAME = "vacant months";

// ============================================================
//  TENANT ADDRESS OVERRIDES
//  For tenants whose receipt should show a different address than
//  the unit they rent (e.g. a separate mailing / shipping address).
//
//  KEY   = tenant name EXACTLY as it appears in the sheet.
//          (Matching ignores capitalization and surrounding spaces.)
//  VALUE = the address to print. Format it the SAME way as your unit
//          addresses: street, then ONE comma, then city/state/ZIP, so it
//          splits cleanly into two lines on the receipt.
//          Example: "456 Oak Ave, Riverside CA 92501"
//
//  This changes ONLY the mailing/shipping address in the recipient block at
//  the top of the receipt. The "Rent Amount" row still shows the actual unit
//  being rented. To add more tenants later, add another line. Leave the
//  object empty ({}) to turn the feature off entirely.
// ============================================================
var TENANT_ADDRESS_OVERRIDES = {
  "Rodolfo Campos": "10073 McKinley St, Rancho Cucamonga CA 91730"
  // "John Smith": "456 Oak Ave, Riverside CA 92501"
};

function getAddressOverride(tenantName) {
  var key = String(tenantName || "").trim().toLowerCase();
  if (!key) return "";
  for (var k in TENANT_ADDRESS_OVERRIDES) {
    if (k.trim().toLowerCase() === key) return TENANT_ADDRESS_OVERRIDES[k];
  }
  return "";
}

// A   B            C             D              E                   F           G              H              I            J                   K          L
// Mon TENANT NAME  BASE RENT($)  EXTRA CHG($)   EXTRA CHG DESC      LATE FEE($) LATE FEE WAIVE PAYMENT METHOD PAYMENT DATE PAYMENT RECEIVED($) BALANCE($) ON TIME?
var COL_MONTH    = 0;
var COL_TENANT   = 1;
var COL_RENT     = 2;
var COL_EXTRA    = 3;
var COL_LATE_FEE = 5;
var COL_WAIVE    = 6;
var COL_METHOD   = 7;
var COL_DATE     = 8;
var COL_RECEIVED = 9;
var COL_BALANCE  = 10;
var COL_ONTIME   = 11;

var MONTH_ORDER = {
  "January":1,"February":2,"March":3,"April":4,
  "May":5,"June":6,"July":7,"August":8,
  "September":9,"October":10,"November":11,"December":12
};

var TIME_BUFFER_SECS = 60;

function getLogoBase64() {
  var parts = [];
  parts.push("iVBORw0KGgoAAAANSUhEUgAAAHgAAAB4CAYAAAA5ZDbSAAA1F0lEQVR42u29d5xb1Zk3/n2ec66kqS4wpiaUTYDY2BSDC9jW2BjsEAMxoKEYSGEDeVNgE3bzS3az0SibTXZDsmRD3iR2CIRQMwMB08HAWMamGIZisAOhd3DBHk+TdM85z++Pe69GM6MZj7vh9fkgPJKupHvv9zy9AbvX7rV77V671+61e+1eu9c2X/T/2DVGf0ufY+STevHqkwNimlOpUVxXV6fePPBAxptvDgSklP98SiWTderAAw/kL3/5y8hms7speOeuNCeTizk7apSgudmWO4KZcemll1Y8/847sfWru72NG9bG0dWN2r1rneGR3fvsX+3uvf76TiayA5AwJ5NJHjVqlDQ3N7uPI6V/vABOpzm5eDFns1lberNFhGZ/8ewDPmrbcGjB9z8rVg5zzhzshPYFMFLgKiDiiZOYACAiJ0COiSwzbWDQGmJ+i4he1govxuI1L37u6ENfufryy9t7/X4qpVIAPk5gfxwAplQqxaU3lQBM/cLpn9247qNpvnNTARkPwWfAnCAQIIDAQZyDhDiUCl8RgAig6FUiMDNECCAJDgDeU0wvaFbZisrYkgljP9d6xRVXdEcnlUwmdTZb74CM2w3wFp5bMplU2WzWRC8cP+uUMZ1t7adZJ3OcuPEgFQMEIi58iIPAhRdGIKL+1yk9TwkIdoAEuId7gYhUBDoRQ8SBCK8z0wNVVdW3HXL8MdlrM5lcUY9JpwWZXRNo2iXPKZXiSK6mUqnq197bcEbe5C+w1k1TSmlxDtZZiIglQIiYQ3KkfoyTBtGVqeQ16vM+BTtHBEIQRayIlQ4Ocu6VmNZ/GVa753Ut9ze/FMlrpNPY1YDepQBOpVKqOQR2ximn7LVhfeeF+YK5kMAHizg4ZyHiTEiZHJ0/DXYZNESDiPoTeJ/jnYg4QJiYmVkDIrl4zLu9OqF/veSh+x8rsUx2GRm9awCcTjMyGQEgydNOG77+w/ZLjPW/yUqNcsbAOWcDJIkBkPS5d7SpyygLmESMfNNLej8RwEHEEbFWWgPioFj9tSpe8bNHs/c+1SOje8TL/7MARzeCCDhqyowv53OFHwmpg5w1gDhDRAwQ973j0usCaGAXxlDYNDYX5OILIiKOiJhZEyA2FotdM3zYsJ+03PPXNwEQ0mnamWx7JwKcZiCg2onTTxrf2ZX/uQhmOGvgnDNEpCLipE2dPg3BHzXUDbBJYAd4Q8SCoJTyQCIfxeKxzDPLWn7txO1UaqadSbUiaT7yuMX/aqz7oQjFrfEt9cjXshhu/elL+c8OukmGLk5FxBCRVtoDsyyuqo5/+7FFi14AUgrY8fYz7Sxwp5zw+UM2dHT9QQTTrPEBiAVIbeoMaeiXELolRaTI0aVoA5fI7sicor5fJoNgsQmiF4hYVkpD0BmPxf75mUcf/n0J53KfRIAjyrTjjqs/w/p2gQAjrTGGOGTHZYgmAkMGEKclbzsJLFkCkSLi0I4NLafIwxHCFpnIIhIhAohARExoDLNA+ptetOmbV/J7AdvWHjzFf5ow9pBvLliwoKvUWvikAFxkgGMnJn9orPsPEQtxYkNwB+SSNABjDahSXAAWqwhMABDnQERriOldAr8j4j5QWnVq4k7jTLenvZHd3XkFxkg47CmE/SGyDxH2oPB0nHMQsSHgxIOLjd5GtPTW1gUCq7TWRHhyRDxx1iOPLHp9R8nlHQEwA3BNTU3qJ//z2z8YJ1+xft6CiAjEg8vYstaNE4gDSDNz6GKUHBOvYLjHYhWJp2orEis+tdfIt/785z9viNxTg54gM8444ysj17Z9cFB7V35cwfiTnGCKc240M8NZC2etAHAgMEDU+7ypn2jtF8ZyzhArrVm9N6KmZu4jD9+9fEeAvJ0BDuRNKvWdihfferbZif2C8QsGIA3qrSJTGXqV/o4GIWbFrCBi81rpxTGlbhk+YvjDD99z22sDgKmQTFKyzBthJEpCx0RfZUklZ542rq2r7QvG4XRx7igAcDb0oBExqChBhqaWiVhmVkrp9qpEvOHx7AP3bW+QaXtT7pw5cyrfWLPxDgGfYAp5HwSvH6DUH2ApjRUJHDMrVgok8qaOx68bVpm4YckDd70opdeSTKokgPr6epcJHSebcy/S6TQtXryYswBQctNFhCZM/fyMvM1dZI35ooBjgZ3eW8QMhZIhYolYseJCIq5Ob31k8d3bE2TanhsnlUp5q95cczfgZhrf+BSCO5g5W0q1Is4CpJTWYKJXvZj638/ss+efm5ub26JNlEwmebCojohQY2MjAY0YM6a5eL0rUylBYyMaGxuFiMpbx+k0heHJnoDH9FPGtHd3XGKM/yVijjtjXHj+XA7gAZQvByJSWpnKePyUJx958P7tBTJtH3BT3NSUQuby39wqRKdZ3+8Bl4bkRAg8RKwUEa1PJBL/fdQhn/7t1Vdf3R7aWhplQBURam5u5rq6OlqzZo00NDQM2e5sampS0edSqZTrC3qo+QKABYBJMz8/tqsj92Pr7BedCxXGSEMbwKHdy0sq4oiZFKuOioqKWU8uuf+x7aFdb3uAk0mNbNaMnVB/tQW+Yv28T0zekP28IhZgpRSDlGoaWVv7/UcW3fl6iQ3dL9jf3NzMANDQ0NDv5ixdurTmjQ8+GBlzqtY5V1VwTmJxJud0lxbaENt35PovTpnSXg7w8Dv7bJI0I7WKomjX+OSJZ+a7/cuF5EDr+5YoCoIMHOUoOXlHzKyVWrvniJGTWu67/dVtbSfTtsU2YDNjJ9b/mxX3k4ByyRvM3Sgl/xMRQ6w0Ea+pSnjffWrpw9cPBGw6nWYAnMlkimytpaWl+oO1G8aRYLwjOcY5Ge2c219ERhAhrrUOHR0EGyhLOQI2ENN7EFrFzMu9mLdcCl0rGhoaukt+Szc2NtreVJ1mIINAzzhnzzc/+vB/nLHnO2sAONfXfy4DKZIilpVWmvj5SUceOmnBggXdm+0+2xEAR+zl6CknzMnlzZ3WFAwRVGRSUL+f7X3+zokJbEVaMnLYsC+HVKsiJ0YpsGPGjKGIWm+//faanJGThOiLzph6Umr/eDwOcQJjDIw1keYLKVGzKYgQQCkFZgWlNQiEfL4bTvAaCA/Glb6lbmRty/Tp001E1X3ZdylbHXf8jAtNwf8NRBLOWQvq7ZkbyG52TnyltacV33vop0ad0jyAZr8zAWYAcvzMOZ/asLHtaWvdCBGH8nYu9XUECkQcK09pRb+dO6v+0kwmY/oqHRErjoC95Y47DjN5+yXfuXPisdgBrBiFfB6+70skJ0WIiIRCd0Ogm0fpOsR9hGQRfuV5HsXicRjjw1n3gsd8jSJ7/RlnnLE6ArqPOCgmKRwz9aTjunLdf4Fgf2uNIQpMwgEBFrEgVgIYT3v/fNin636zqwFMSKVYmprcuIn1LVYkGQYNVDkNucQTVVQ3WGn2PPW95x5tuTw4JE2lcqj0hjbdfvuhzvIPnLNnxePxRC7XDd/3bUCVTCVeLgGEiEgppQAwlOKi4Wqtg3Mu9FjBEkQCV5hwEHIOgvuxeJxjsThy+dyHzOr3yuZ/3dDQ8FEoIpApCQVGm3Ly9JMP2NjZfrsIHWmNb4hJl7vZImI4YB3rKuKJc1sfWfQANqWK72iAIxZ15KRp/+oL/6cp5INdiwGcx72pxrHSKhbz/vHZZQ//MVTQbImAoqaQaq+57ZrhlTLiB+Lkm14sXtXZ1QmxzoCIJciWcwCgtVKxWAysFKyxyOe7HQQbQGgXwXoKHCaKiUYIpFZAwyoqK0grDWst8vkcjHHhhhEOObvTWuuKykoU8vm3WFzj2Q1nXFOOmiOQU6kLR/7trVdudyJTrfENl96TUpHEtLI2kTjzsewDL24PU2krAQ40viOnzB6dy3U+A2cVSlJpyoscKfqRWXuqOh6/6MmlD/5h/PjxXmtrq18qayPquL75r6cR+JeJROwfOjs64ay1xMQhF7BKsU4kKgAI8vnCOoK0gngZKX425iX+zqZrzeGHH95xyCGH5EsUskR7O6pzubZRjuUQJ+4oCE11kKMT8cQwax1yuS64wPxhEQcA1vNiOp6IwzfmLifmW+edeeab6XRalyp70aZPpVLVL7619j4n7nhrCgZEOoxqWKVjmoB7D6jbb97dd9+4fte0g1MpRbfcYj83fkqLg9TDmlCxGDyYFu1eL+ZdsuLRliv7ghtRxT333BNv68xdzkp/2zc+/ELBELEKLQyntacqKyuRy+c6GLiPNN1cG48vOfnkk9ds4poHZIG3P/DAvt2d3Sc5484XkRkxL4aurk6IOBv8tjgRcVXV1doUzGpnzUXnnZNaGJ5z0aQqAXnYqrc+fNA5HOOM8YmgldbkefrKZ5Y+9E9E5LZndIm2ljUfcVz9PL8g1xuTN8SkaRNfG8gdpT3Fl694Ysn3BgL3T01N+8U51hxPJCZvbNtgIUIgZgn9uZVVlSjkcquV0ldVeBVXnXbarNd7mVD19TxmzRpZuXKlNDY2Sqg597KfAaCxsZHGjBlDdXV1tHjxYlcqU5v+eucEY/xLBXK21h53dXXZUEaTiBjP87TWGsY3Pzz/nDP/M51Oc6lnLLpHs2bN3eftj9YtE8hBEOcSOn7pM48//JuSCNV2iw/TVnyOUqlU5QuvvbdKRPYXEQmM/MHAdVZpTzHjzpXLl54q06b1krkRq7v55lsPF08t1Eof3NXZ6YPghXFbU1lVpX1ruhXk1+zMrxoaGj4odUyU80Jtzoq09ZUrV0oE9g1Nf53AxD/2Yt6srq4uGGNCanYOgFTX1Co/X/jduQ1zv5FqalJNJecQgXz89C8c0ZHvulEr+V7rI4vv7qdv7EoAR/Li8InJ71vrfuZKNMVBXBoOICLFb3/qwH2OeqC5eX14sCul3Guamo5MqNgiBu3Znes2xKzFOSEiqaqqZmv8h3RM/dMZp5zyQrQpAPSivG21RISbm5uLNnfTbQsvNEZ+wUzDu7q6QmXSiQjZESOG666urj/OazjjH4NrSbmgTKJHLHz729+OX3nllfkwfWeXDfgTAEw6KTViw7p3XxLBHgiKPgahXhGBOCLNVYn4jNZlDy0ulTsRuDfe2DyGYrGHARmVz+UsK1bOOaeUZqUURCQ9r+H0HwfAtujGxnq7NdS6OUA3AsgQuVtuueMwH+5arfWEjvZ2A4IGCEzk19TWep2dHb87/+zUN/oqXkXZH6QI77CUHd4C6lUApGvD6ouZ9Z5wzg7+PQIRcUp7yvPUFa3LHlqcTCZ1BG46neaGhgbbdNdde0tM38OEEFylnHM2Fouz0mqjFXfavIbTf5xOpzktwpnMdLMjwA1lt8sQuZaWFn3mmae+qFyhvmD8m2qGDdMEMqHN57W3t/tVVdX/50833PSvmUzGRGKjl7dyB6fQ0pYcn0qlqla+9t6LAuwrQdYMb5I1M702e+qEsVdccUUhZMsSybuDDz6YV73yxkMVicTUzo4Ow0pp58TG454SwfsiOGVew9zW+fPnexdffLGPnbhK7d6bbrntN7FY/Jvt7e0GQGTn5qtrauJdXR3nXXB2ww1lvF47dPGWUO/Lb687G6z2cy5yqg8UTQi8BMREiXj8O1dccUV3KpUqujwaGxtVQ0ODfW7VS7+srKyY2tGx0YBJO2ddLKaVE3xoxZ85r2Fua0tLi97Z4EYRKxGhpqYmdc6Zc7/V1dX1i+rqGg2IERETjyfi+Xz+A83qfRGhlanUTi1h2VwKZhGR0cdMeQJEx4izrpjqSuVDf8xaEfDgqtalJyKVUugjd2+4+ZZZyvPuy+W6DQAtIqK1J8zU6Rzqzz/7jKdbWlp05PDfVVaYSKAymYy57qZbrq6orPiKdQ6FfOHZXKEz9bULLnil1Fmzy1NwKpVSANykGbOOBnCMOAMM2AJCoixVApyrqan4IQCkSm7OypUrpamppVoYv3POiohwIO+UU1qxb+x52wFcCq9jq120RCSNjY22qalJxZX7Wnd3bqkpFB6C35X82gUXvNLU1KQyu0CloR7qgatXryYA6OjsPpdYkTPWEEEXQwjSx+EcJH4rpfi+JxYvegIAR4pVc3MzZzIZe93NY39YVVV1UFtbmyEi7ZzY2mHVqquj4z++fG7DHfPnz/emT5/ub0NuJSUeo6126hNRVJsk8++4Y9aIXC7fcP75VkSYiOyuwGmGSsGUzWbNRfPne86508RZBEVhg+nOQeAmEYv9MqQcAoC0CKdSKXfTX//6D8R8aWdHhyMiJSK2orJCdXZ1PHH+OanGdDqtL774IrMNr1NEhMfXz/63efPm1RZNlk04cwZ5oMQ7RhefempXJJ+JaJepEeYhsmcGgOV/uvlYAP8gYt1gnxXAMSsGZMWTjzz4cEi1FgDGNDcTEYmfN/8ej8cT1loHgJgVWWMNw32DiNyYMWOkxFGw1ZSbTqd57KTk9X6h8JPnX3134alf/WoNMhmXHhhk2cSjj0gOqiB2lOm2TVl0xJ59Y+cELQ1slAA+oE+SFXMipq4mIhd5voo2b9PCz+SdOaers1NAUM5ZW1NTqzo6uuZ/5byzn06n07qhocFsI3AhIjRu8owbRXBWobsrxzpW//oLr9w5Z86ckzOZTFcZ5wNPmDC7GiMBfARgZM8b1hiq9vfLZ7PX5vqya+yCa0gUHOZDwVlbL1FS08BVYUJEGuK6ampG3Bp+3pX+XpfJ/5+KikRMnLMCQCvN3V3dbVXDK38cUoLbRuCSiNDRU2b+xTl3lvGND6KENQVjRZJvrmm/a968ebU9lBxQ81HJkw5ut+1/b1/T/kq763i5fW3w6Fjb/mJXW+6VtsJb/xnajRq7+NJDZXFTZ83dZ/WaD8eRc/03Rm+sHTMrzbwse99t74THulA2mdtvv71mfUd+Xi6XQ9jhxFZUVeruXPeChjlzPgi1T7stwGUmd9SUmTf5BXOmMVHqLoEI2hrfQHvTn3/1nfvmzZs3O5PJbBw//iKvtRUu7lVU5Ll7ryDtqOT6XFDmApLh+JisTVJwJH9znZ1HKKWqgj4VvdOLilpH2LVGiCEKCxF0yuHAqbFYAUBbt39iZVXlXr7vWwGImVV3d3cOLL8DQCtXrpRtAS4BbsyxyWuNMWf3gNtzCBFpa3xjrZv8/Cvv3jV79rza1tYFfsBtjYhzIk5EJPzXiTiIHxaj2k8MwJH8zZv8UWH1nusLbh9vqxJrXG2icjEAydbXOwAYM2ZNZD/NJUDCh01UVJA4e+8FDQ2vNzU1ba1jIFJ03LjJyaucyAXG+D4xgtTd3voviFgbY4wVN/X9je/fe+GFF44EIATR5TRnkpDtf4wayG0S4OyoUQIAxrpxva2HsssRMYHotTGfPf3vAIBMRiBCgXL1aIWI1BcKBSrmUomAybsOIrSyro62ni2zO+q46X+2DhdaUzBAaS1UD3lHYEeUbIw57qmVr9134onnVUHF2omGVILx8QcYzc2OiMCEw0QciMNU2PK+Z8dKQXu6dcGCi30EXiNpCisPnHr/iJgX29/3fRER0lqr7lz32j2GVzwEImmsr7dbAS4zkTvy+OnX5X17vl/wfaAn0U0GgIpKQXb22A/a3rp7WE3iYACm9/HysQSah3DjZNa559Y6h33DXNeBeyaE1+8xLweAZMje60LKNAaTY/E4iGCJyMbjcSiipSeffPLGpqYmtYWmBgEpBmDHTqq/Kp835xm/4BOJ19eaDfviFLMoqIQDE5F2xnfG2uQ7b733l8BawMd+bQLgdCB/13XWCTAiApAG8AoAYIhAiP8GAKNC9r548eLAhnT2WHGBjiZhGjIxtQCgui1jz2FbiGY7dmLy98baCwNwB6hilCBNtzx0hDDny/nGjEAgh/tfY+Bgl08EwKnUKgKA9s6uvQjwoh4YMrBvkp2z4sW8twLuPjoIC4Zmj4AOCWuCCIAq+AUIYwUAWbNmjWwJuESw4yYm51snF/t+wUSmUH/1TxyxYk+puwgUdeaQMv5lpvAS");
  parts.push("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");
  parts.push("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");
  return parts.join("");
}


// =============================================================
//  MENU
// =============================================================
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Receipts")
    .addItem("Generate Receipts...", "showReceiptPanel")
    .addSeparator()
    .addItem("Diagnose (check setup)", "diagnose")
    .addToUi();
}

function showReceiptPanel() {
  var html = HtmlService.createHtmlOutput(buildSidebarHtml())
    .setTitle("Generate Rent Receipts")
    .setWidth(340);
  SpreadsheetApp.getUi().showSidebar(html);
}


// =============================================================
//  STEP 1: Load months
// =============================================================
function getAvailableMonths() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = ss.getSheets();
  var monthSet = {};
  for (var i = 0; i < sheets.length; i++) {
    var name = sheets[i].getName().trim();
    if (SKIP_SHEETS.indexOf(name) !== -1) continue;
    var data = sheets[i].getDataRange().getValues();
    for (var r = 0; r < data.length; r++) {
      var col0 = String(data[r][0] || "").trim();
      var m = col0.match(/^(\d+)\)\s*(\w+)/);
      if (m && MONTH_ORDER[m[2]]) monthSet[m[2]] = true;
    }
  }
  var months = Object.keys(monthSet);
  months.sort(function(a, b) { return MONTH_ORDER[a] - MONTH_ORDER[b]; });
  return months;
}


// =============================================================
//  STEP 2: Load tenants for a month
// =============================================================
function getTenantsForMonth(selectedMonth) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = ss.getSheets();
  var tenantSet = {};
  var vacantSet = {};
  for (var i = 0; i < sheets.length; i++) {
    var name = sheets[i].getName().trim();
    if (SKIP_SHEETS.indexOf(name) !== -1) continue;
    var data = sheets[i].getDataRange().getValues();
    var address = "";
    for (var r = 0; r < data.length; r++) {
      var col0   = String(data[r][0] || "").trim();
      if (String(data[r][2] || "").trim() === "BASE RENT ($)") { address = col0; continue; }
      var tenant = String(data[r][COL_TENANT] || "").trim();
      var recv   = toNum(data[r][COL_RECEIVED]);
      var m = col0.match(/^(\d+)\)\s*(\w+)/);
      if (!m || m[2] !== selectedMonth) continue;
      if (isVacantName(tenant)) vacantSet[vacantLabel(address)] = true;
      else if (tenant && recv > 0) tenantSet[tenant] = true;
    }
  }
  var tenants = Object.keys(tenantSet);
  tenants.sort();
  // Vacant units go last, one entry per unit.
  return tenants.concat(Object.keys(vacantSet).sort());
}


// =============================================================
//  VACANT UNITS
// =============================================================
// A unit is vacant for a month when its TENANT NAME cell says "Vacant".
function isVacantName(name) {
  return /\bvacant\b/i.test(String(name || ""));
}
function vacantLabel(address) {
  return "VACANT - " + address;
}

// Looks back through the same unit's rows (rowIndex = the vacant row) to find
// the first vacant month in a row and the last tenant before it.
function getVacancyInfo(data, rowIndex) {
  var info = { firstVacantMonth: "", monthsVacant: 0, lastTenant: "", lastTenantMonth: "", lastRent: 0 };
  for (var r = rowIndex; r >= 0; r--) {
    var m = String(data[r][0] || "").trim().match(/^(\d+)\)\s*(\w+)/);
    if (!m || !MONTH_ORDER[m[2]]) break;   // reached this unit's header row
    var name = String(data[r][COL_TENANT] || "").trim();
    if (isVacantName(name)) {
      info.firstVacantMonth = m[2];
      info.monthsVacant++;
    } else if (name) {
      info.lastTenant      = name;
      info.lastTenantMonth = m[2];
      info.lastRent        = toNum(data[r][COL_RENT]);
      break;
    }
  }
  return info;
}


// =============================================================
//  RENT INCREASE TRACKER
// =============================================================
// Reads every unit row of the tracker. Returns null if the tab or one of the
// needed columns is missing.
function loadRentTracker(ss) {
  var sheet = ss.getSheetByName(RENT_TRACKER_SHEET);
  if (!sheet) return null;
  var data = sheet.getDataRange().getValues();
  var col = null, rows = [];
  for (var r = 0; r < data.length; r++) {
    if (!col) {
      var c = {};
      for (var i = 0; i < data[r].length; i++) {
        var h = String(data[r][i] || "").replace(/\s+/g, " ").trim().toLowerCase();
        if (h === "property address")           c.address   = i;
        else if (h === "tenant name")           c.tenant    = i;
        else if (/current rent/.test(h))        c.current   = i;
        else if (/new rent \(\$\)/.test(h))     c.newRent   = i;
        else if (/effective date/.test(h))      c.effective = i;
        else if (/^notice sent/.test(h))        c.notice    = i;
      }
      if (c.address !== undefined && c.tenant !== undefined &&
          c.newRent !== undefined && c.effective !== undefined) col = c;
      continue;
    }
    var address = String(data[r][col.address] || "").trim();
    if (!address || toNum(data[r][col.newRent]) <= 0) continue;
    rows.push({
      address:     address,
      key:         addressKey(address),
      tenant:      String(data[r][col.tenant] || "").trim(),
      currentRent: col.current === undefined ? 0 : toNum(data[r][col.current]),
      newRent:     toNum(data[r][col.newRent]),
      effective:   fmtDate(data[r][col.effective]),
      noticeSent:  col.notice === undefined ? true : String(data[r][col.notice]).toLowerCase() === "true"
    });
  }
  return col ? rows : null;
}

// "8763 Sierra Madre, Rancho..." and "8763 Sierra Madre Ave, Rancho..." give the
// same street; the unit (Apt A / #A) is kept apart. City and ZIP are ignored.
function addressKey(address) {
  var a = String(address || "").toLowerCase();
  var lc = a.lastIndexOf(",");
  if (lc !== -1) a = a.substring(0, lc);
  var unit = "";
  a = a.replace(/(?:\bapt\b|\bunit\b|#)[\s.#]*([a-z0-9]+)/, function(all, u) { unit = u; return " "; });
  a = a.replace(/[.,]/g, " ")
       .replace(/\b(ave|avenue|st|street|ct|court|dr|drive|rd|road|ln|lane|blvd|way|pl|place)\b/g, " ")
       .replace(/\s+/g, " ").trim();
  return { street: a, unit: unit };
}

// True when two spellings look like the same tenant: at least two names in
// common ("Elsi C. Rosales" / "Elsi Rosales"). Accents and initials are ignored.
function sameTenant(a, b) {
  function words(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .split(/[^a-z]+/).filter(function(w, i, all) { return w.length > 1 && all.indexOf(w) === i; });
  }
  var wa = words(a), wb = words(b);
  var common = wa.filter(function(w) { return wb.indexOf(w) !== -1; }).length;
  return common > 0 && common >= Math.min(2, wa.length, wb.length);
}

// Decides the rent for the next month. The tracker's new rent is used only when
// its effective date falls in the same month as the next due date, so the other
// months keep the BASE RENT from the rent roll.
// "warning" is text to show in the side panel when something needs a look.
function getNextRent(tracker, address, tenant, baseRent, nextDueDate) {
  var result = { rent: baseRent, effective: "", warning: "" };
  var nextMonthYear = nextDueDate.substring(0, 2) + nextDueDate.substring(5);   // "01/2027"
  var due = (tracker || []).filter(function(t) {
    return t.effective.substring(0, 2) + t.effective.substring(5) === nextMonthYear;
  });
  if (due.length === 0) {
    // Increases start in January, so a December run without any is worth a warning.
    if (nextDueDate.substring(0, 2) === "01") result.warning = "NO_TRACKER";
    return result;
  }

  var key  = addressKey(address);
  var unit = due.filter(function(t) {
    return t.key.street === key.street && (t.key.unit === key.unit || !t.key.unit || !key.unit);
  });
  var hit = unit.filter(function(t) { return sameTenant(t.tenant, tenant); });

  if (hit.length !== 1) {
    result.warning = tenant + " (" + address + "): " +
      (unit.length === 0 ? "this unit is not in the tracker" :
       hit.length === 0  ? "the tracker has a different tenant (" + unit[0].tenant + ")" :
                           "the tracker has more than one matching row") +
      ". The receipt shows the current rent.";
    return result;
  }

  var t = hit[0];
  result.rent      = t.newRent;
  result.effective = t.effective;
  if (t.currentRent && roundMoney(t.currentRent - baseRent) !== 0) {
    result.warning = tenant + " (" + address + "): current rent is " + fmtMoney(t.currentRent) +
      " in the tracker but " + fmtMoney(baseRent) + " in the rent roll.";
  } else if (t.newRent > baseRent && !t.noticeSent) {
    result.warning = tenant + " (" + address + "): the tracker does not show the increase notice as sent.";
  }
  return result;
}


// =============================================================
//  QUEUE INIT
// =============================================================
function initQueue(mode, selectedMonth, selectedTenant) {
  var ss        = SpreadsheetApp.getActiveSpreadsheet();
  var sheetYear = new Date().getFullYear();
  var tm = ss.getName().match(/20\d\d/);
  if (tm) sheetYear = parseInt(tm[0]);

  var sheets   = ss.getSheets();
  var queue    = [];
  var tracker  = loadRentTracker(ss);
  var warnings = [];

  for (var i = 0; i < sheets.length; i++) {
    var sheetName = sheets[i].getName().trim();
    if (SKIP_SHEETS.indexOf(sheetName) !== -1) continue;
    var data    = sheets[i].getDataRange().getValues();
    var address = "";

    for (var r = 0; r < data.length; r++) {
      var row  = data[r];
      var col0 = String(row[0] || "").trim();

      if (String(row[2] || "").trim() === "BASE RENT ($)") {
        address = col0;
        continue;
      }

      var m = col0.match(/^(\d+)\)\s*(\w+)/);
      if (!m || m[2] !== selectedMonth) continue;

      var tenant     = String(row[COL_TENANT]   || "").trim();
      var baseRent   = toNum(row[COL_RENT]);
      var extra      = toNum(row[COL_EXTRA]);
      var lateFeeRaw = toNum(row[COL_LATE_FEE]);
      var isWaived   = String(row[COL_WAIVE] || "").trim().toLowerCase() === "waived";
      var lateFee    = isWaived ? 0 : lateFeeRaw;
      var method     = String(row[COL_METHOD]   || "").trim();
      var payDate    = row[COL_DATE];
      var received   = toNum(row[COL_RECEIVED]);
      var balance    = toNum(row[COL_BALANCE]);
      var onTime     = String(row[COL_ONTIME]   || "").trim();

      if (isVacantName(tenant)) {
        if (mode === "single" && vacantLabel(address) !== selectedTenant) continue;
        if (received > 0) {
          warnings.push(address + ": marked Vacant but has a payment of " + fmtMoney(received) + ". No receipt was made for it.");
          continue;
        }
        var vac = getVacancyInfo(data, r);
        queue.push({
          isVacant:         true,
          propertyAddress:  address,
          tenantName:       "Vacant",
          rentalMonth:      selectedMonth,
          rentalYear:       sheetYear,
          firstVacantMonth: vac.firstVacantMonth,
          monthsVacant:     vac.monthsVacant,
          lastTenant:       vac.lastTenant,
          lastTenantMonth:  vac.lastTenantMonth,
          lastRent:         vac.lastRent
        });
        continue;
      }

      if (!tenant || received <= 0) continue;
      if (mode === "single" && tenant !== selectedTenant) continue;

      // Prior balance = balance from the PREVIOUS month's row for this tenant
      // Col K accumulates — so the prior month row shows what they owed before this month
      var currentMonthNum = MONTH_ORDER[selectedMonth];
      var priorBalance = 0;
      if (currentMonthNum > 1) {
        // Look backwards through the sheet for the previous month row for this tenant
        for (var pr = 0; pr < data.length; pr++) {
          var prow = data[pr];
          var pc0  = String(prow[0] || "").trim();
          var pm   = pc0.match(/^(\d+)\)\s*(\w+)/);
          if (!pm) continue;
          var pTenant = String(prow[COL_TENANT] || "").trim();
          if (pm[2] !== selectedMonth && pTenant === tenant) {
            // Find the row with month number = currentMonthNum - 1
            var pMonthNum = MONTH_ORDER[pm[2]];
            if (pMonthNum === currentMonthNum - 1) {
              priorBalance = toNum(prow[COL_BALANCE]);
              break;
            }
          }
        }
      }

      var isLate       = (onTime === "No");
      var totalDue     = baseRent + extra + lateFee + priorBalance;
      var nextMonthIdx = MONTH_ORDER[selectedMonth];
      var nextMonthNum = (nextMonthIdx % 12) + 1;
      var nextYear     = nextMonthNum === 1 ? sheetYear + 1 : sheetYear;
      var nextDueDate  = String(nextMonthNum).padStart(2,"0") + "/01/" + nextYear;
      var lateDueDate  = String(nextMonthNum).padStart(2,"0") + "/05/" + nextYear;
      var next         = getNextRent(tracker, address, tenant, baseRent, nextDueDate);
      var nextRent     = next.rent;
      if (next.warning && warnings.indexOf(next.warning) === -1) warnings.push(next.warning);
      var nextLateFee  = Math.round(nextRent * 0.10 * 100) / 100;
      var nextMonthKeys = Object.keys(MONTH_ORDER).filter(function(k){ return MONTH_ORDER[k] === nextMonthNum; });
      var nextMonthName = nextMonthKeys.length ? nextMonthKeys[0] : "Next";

      // The unit address (read from this sheet's header) is the property
      // actually being rented — it always appears in the "Rent Amount" row.
      // A per-tenant override only changes the mailing/shipping address shown
      // in the recipient block at the top of the receipt.
      var mailingAddress = getAddressOverride(tenant) || address;

      queue.push({
        propertyAddress: address,
        mailingAddress:  mailingAddress,
        sheetName:       sheetName,
        tenantName:      tenant,
        paymentDate:     fmtDate(payDate),
        rentalMonth:     selectedMonth,
        rentalYear:      sheetYear,
        rentDue:         baseRent,
        extra:           extra,
        lateFee:         lateFee,
        lateFeeRaw:      lateFeeRaw,
        isWaived:        isWaived,
        totalDue:        totalDue,
        amountPaid:      received,
        balance:         balance,
        priorBalance:    priorBalance,
        paymentMethod:   method,
        isLate:          isLate,
        nextDueDate:     nextDueDate,
        lateDueDate:     lateDueDate,
        nextMonthName:   nextMonthName,
        nextRent:        nextRent,
        rentEffective:   next.effective,
        nextExtra:       extra,
        nextLateFee:     nextLateFee,
        nextTotal:       nextRent + extra
      });
    }
  }

  if (queue.length === 0) {
    return { success: false, message: "No paid or vacant rows found for the selected options.", total: 0 };
  }

  PropertiesService.getScriptProperties().setProperty("RECEIPT_QUEUE", JSON.stringify({
    queue: queue, nextIndex: 0, total: queue.length,
    selectedMonth: selectedMonth, sheetYear: sheetYear,
    newCount: 0, skipCount: 0, vacantCount: 0,
    warnings: warnings.map(function(w) {
      return w === "NO_TRACKER"
        ? 'No new rents for January ' + (sheetYear + 1) + ' were found in the "' + RENT_TRACKER_SHEET + '" tab. Receipts show the current rent.'
        : w;
    })
  }));

  return { success: true, total: queue.length };
}


// =============================================================
//  PROCESS BATCH
// =============================================================
function processBatch() {
  var props = PropertiesService.getScriptProperties();
  var raw   = props.getProperty("RECEIPT_QUEUE");
  if (!raw) return { done: true, message: "No queue found.", newCount: 0, skipCount: 0 };

  var state    = JSON.parse(raw);
  var queue    = state.queue || [];
  var idx      = state.nextIndex || 0;
  var deadline = Date.now() + (360 - TIME_BUFFER_SECS) * 1000;

  var rootId         = extractId(DRIVE_ROOT_FOLDER_URL);
  var rootFolder     = DriveApp.getFolderById(rootId);
  var combinedFolder = getOrCreateFolder(rootFolder, "Receipts " + state.sheetYear);

  while (idx < queue.length && Date.now() < deadline) {
    var item = queue[idx];
    try {
      var tenantFolder = getOrCreateFolder(rootFolder, item.isVacant ? VACANT_FOLDER_NAME : sanitizeName(item.tenantName));
      var fileName     = sanitizeName(item.isVacant ? "Vacant - " + streetPart(item.propertyAddress) : item.tenantName) +
                         "_" + item.rentalMonth + "_" + item.rentalYear;
      // Always replace the monthly receipt PDF if it already exists.
      // This is important after layout or balance fixes; otherwise Apps Script
      // would skip the old PDF and keep showing the previous mistake.
      var existing     = tenantFolder.getFilesByName(fileName + ".pdf");
      while (existing.hasNext()) {
        existing.next().setTrashed(true);
      }

      var htmlContent = item.isVacant ? buildVacantHtml(item) : buildReceiptHtml(item, false);
      var htmlBlob    = Utilities.newBlob(htmlContent, MimeType.HTML, fileName + ".html");
      var pdfBlob     = htmlBlob.getAs(MimeType.PDF);
      pdfBlob.setName(fileName + ".pdf");
      tenantFolder.createFile(pdfBlob);
      if (item.isVacant) state.vacantCount++;
      else state.newCount++;
    } catch (e) {
      Logger.log("Error for " + item.tenantName + ": " + e.message);
    }
    idx++;
  }

  state.nextIndex = idx;

  if (idx >= queue.length) {
    var combinedMsg = "";
    // Vacant pages stay in their own folder, so the combined PDF only has
    // receipts that go to tenants.
    var paidItems = queue.filter(function(q) { return !q.isVacant; });
    if (paidItems.length > 0) {
      try {
        var combinedFile = buildCombinedPdf(paidItems, state.selectedMonth, state.sheetYear, combinedFolder);
        combinedMsg = " Combined PDF saved: " + combinedFile.getName() + ".";
      } catch (e) {
        combinedMsg = " Individual PDFs were processed, but the combined PDF failed: " + e.message;
        Logger.log("Combined PDF error: " + e.message);
      }
    }
    if (state.vacantCount > 0) {
      combinedMsg += " " + state.vacantCount + ' vacant page(s) saved in "' + VACANT_FOLDER_NAME + '".';
    }
    var warnings = state.warnings || [];
    if (warnings.length > 0) {
      combinedMsg += "\n\nPLEASE CHECK:\n- " + warnings.join("\n- ");
    }

    props.deleteProperty("RECEIPT_QUEUE");

    return {
      done: true,
      message: "Done! " + state.newCount + " receipt PDF(s) saved/replaced." + combinedMsg,
      hasWarnings: warnings.length > 0,
      newCount: state.newCount,
      skipCount: state.skipCount
    };
  }

  props.setProperty("RECEIPT_QUEUE", JSON.stringify(state));

  return {
    done: false,
    processed: idx,
    total: queue.length,
    message: "Processing " + idx + " of " + queue.length + "...",
    newCount: state.newCount,
    skipCount: state.skipCount
  };
}


// =============================================================
//  COMBINED PDF
// =============================================================
// The old combined version let the body keep display:flex from the single-receipt
// view. When multiple 8.5in receipts were added side-by-side in one flex row,
// Apps Script's PDF converter could render the first PDF page as blank.
// This version forces block layout and gives each receipt its own letter page.
function buildCombinedPdf(queue, month, year, folder) {
  if (!queue || queue.length === 0) {
    throw new Error("No receipts found to combine.");
  }

  var combinedName = sanitizeName(month + "_" + year + "_All_Receipts") + ".pdf";

  // Remove the previous combined PDF so the folder only keeps the newest one.
  var old = folder.getFilesByName(combinedName);
  while (old.hasNext()) {
    old.next().setTrashed(true);
  }

  var pages = [];
  for (var i = 0; i < queue.length; i++) {
    pages.push(buildReceiptHtml(queue[i], true));
  }

  var combinedPdfCss =
    '<style>' +
      '@page{size:letter;margin:0;}' +
      'html{margin:0!important;padding:0!important;background:#fff!important;}' +
      'body{' +
        'display:block!important;' +
        'justify-content:initial!important;' +
        'align-items:initial!important;' +
        'width:8.5in!important;' +
        'min-width:8.5in!important;' +
        'margin:0!important;' +
        'padding:0!important;' +
        'background:#fff!important;' +
        'overflow:visible!important;' +
      '}' +
      '.receipt-container{' +
        'width:8.5in!important;' +
        'height:11in!important;' +
        'margin:0!important;' +
        'padding:0!important;' +
        'box-shadow:none!important;' +
        'page-break-after:always!important;' +
        'break-after:page!important;' +
        'page-break-inside:avoid!important;' +
        'break-inside:avoid!important;' +
        'overflow:hidden!important;' +
      '}' +
      '.receipt-container:last-child{' +
        'page-break-after:auto!important;' +
        'break-after:auto!important;' +
      '}' +
    '</style>';

  var fullHtml =
    '<!DOCTYPE html>' +
    '<html>' +
      '<head>' +
        '<meta charset="UTF-8">' +
        '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
        getReceiptCss() +
        combinedPdfCss +
      '</head>' +
      '<body>' +
        pages.join("") +
      '</body>' +
    '</html>';

  var htmlBlob = Utilities.newBlob(
    fullHtml,
    MimeType.HTML,
    combinedName.replace(".pdf", ".html")
  );

  var pdfBlob = htmlBlob.getAs(MimeType.PDF);
  pdfBlob.setName(combinedName);

  var file = folder.createFile(pdfBlob);

  // A very tiny PDF usually means the converter returned an empty/blank result.
  // This gives you a real error instead of a false "saved" message.
  if (file.getSize && file.getSize() < 1000) {
    file.setTrashed(true);
    throw new Error("The combined PDF was created too small, likely blank. Try generating fewer receipts at once.");
  }

  return file;
}



function getMontserrat400() {
  var p = [];
  p.push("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");
  p.push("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");
  p.push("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");
  p.push("WbJmy56jnJy5cpdbXp7y8+bLX0GFFVVcoJJKK6u8iioLVlV1NdWaIMp4t9x32x0PopZ1IfUhDRGqQFNZa9k4Q3FJS3NZoZHV77hiMWHRwfEOpwMfFzz5tKo7RbbUBSEuLLRbYDUa+Z3Bt2suj6ivK1vINbd5JupzeHJ6kV/Oc5v6DbbGxqRgu19ClHU/Uyjroy5YV9FS9Ga+oiwHGFAjjKaijSMmHIzQ5FCTU2FEDF2dQQ4ACDQBYwBAOAEIXAeBtZmQWmw37grvKojP1rp86lDUEfYL0XbCpxR9Sr6aqvP8B6pyJp3EXxPVEZ/6tCO++Ogd9t16FJxcDj/jKYfipqb6tpaGaL6caC66CYlGQhv3JOR6cwIe71Bh9J9P1Vj2W0g5SwDleNFXjgiR5PADrrUEP64qujlYU8oUO8OiWCJbKD91I3ajDeZhjZw6I715KV5ldGV9ffWnPkWBraNK65u/6ilu0sj1XKFeIi7BolGTF/M3Oa5Cscf65VBedswkIrFekJpQBL04auoRAExFbYkzF4q0wc5M9ObJSsUe6xeinMaYOSdMw/jqTf0Hh8D8I1QURF9xSqzg2PqIK+4xboNz/FomUNNQyExRwRE4jdcY/79liIExeUzd5d05anHlHdh6NWqXqOeBosi/4zypS0wpTRNR/m2EZE4LSC34pD/SeCRnGkzcQm4WpDmZaShjAjtjZxorHdLMtJCRCiE9tSdNi28VTqu29KRMd7O0zXUT6TpOVwmUE4ur7OCmV0OHm6eSF8Qou4sPTtD6vJb4H/ShWom1ID/wYdDgFp/4wh+GY1pN1GcvTs1fjtsj+mOjv7XlofyCJ56HUMijJyFQsApaTXTRQ8yn8DHYXZgyAy3ENNQ/cx3mXM8887wVqplyheva13u0yB1vAzX60/CQXS0+XbLihji8NIS9sA18l4jlYUyNGhh6wbDabEtC/Jz++OkT9A0P8XVZvmvwNsEnomCUSTNtwo1nRQpSD/Ks+LxI7XHmipTidwBSJcudg4vUqtBSo0Iuh9cCAAAA");
  return p.join("");
}

function getMontserrat500() {
  var p = [];
  p.push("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");
  p.push("5sCWwFbA1sB2wPbAPsABQJzihkBfYzX/HAwVwfjTXy2wh4z5ZF3ldoOB/Gor54s/r3Y6J7/eyu2UDffXR3Y3X3H45qd7W7bcif+1COgaQHAJSdGMc8VixWnENgLP2OjbfF+7G1I16O5OqAr1PdMvCLL7Y+EFyP4UKSA2vHJ/xuWBOTUNxwfvR2D3cPRcx8iB0KKBg0WMBJHp/q6GgpIKCDnQAyg0ASH9aTv6vdzklmyyn7rY8VZWHT1THPzhhav+MG6z2TqE0JVSpsbDjyAlsBHRYwOiEUJ1EIRd+wjWSm8y3TgaGnYzcFvey8QBxYVFQSqID/FhyOFb3At8ZmpU+X0et/Qz1T+RzJ52Xa+xh9DQBBzGgjzkVkP5PLiT0DpRR0DATylXRAcRn44SuNbBgHk9cA7ozweLqKqqt0EGVVXelqIBeSnN0I2mdSA6GTVQ85MRcZozvIqcxCCS1X4DVWW2IlGnpwk2JlDrH7w/EW1qeClQNDiiKJFQqEDEgkLCAM1ER4ENByRylAZoEm1OAdERBE2u0VE5hZa6EeNAcIDpcgYEUuUspGNLneF7sj1QTA2PNzpgHyoNIhxF4RfKTKr0XY8rPmOmzFlKyJote46cJeYqKXeeZJrbt8i05sFRtm9+VSO6ahWVnClDDTYTAFmLSUZT8rhwWw5sqSKoqGCne35vuJGmhFU1V0t8Y4lGnejK7jexoM5dAbCeefbZUaQ8R5+yk8FewL4A2OJzhYHDYOprcvLGArRb9MVHgFcBauiiwGQULOMsGN6Q6Wsd9bOY1QHwRSRsXWlmNejAM0ks4Eb1zwDIsH4DUEADDEdBYDi63gDWVoAhAgYIyrTZM26EY7jmTe7L3d7dE0XRlJhyHM9HbX1u/RDHGOJW3IvX8Ta+z3pDJG1+I64hobaa9SswgFVIlgc8JzSvaUdPBlRDiY5/H/u4cYuv4s1nwb0eAzYG0GVNBPx/6H+l/wUBwH9/rcp77n4E8OXfa75/YuWT7IOTD8KPjz46/+JuAQRYHdjZVwFAbmwbgFzP0bauHi1R/2u5w4h3HPGNf93zrtPOOOxHrznuVWNe94bf/ewXk96DWBIychpaOnpmFgmsbBx8AnhBIWFp0mXIlO28cRf87VxCOUqUKlepTr0GjTp16zHJZFPNNd8CCy22xEqrrLbGemd94Zw/veuAr3zna9/70ocJfGSTa/7yKIlP/eGg5xL5x30Hk3rGZtc95UlPGyVA0EQYQmJSagpKKiZx4hlx7JI4JfJw+RlVqohkKbL4LVIgV54i+QoVK1OrSrUa7Zq1aFVhipmmmW62GX5RZYWllllurXnW8ZqTvNw7qz2GWJJdNeGiy664tGlURQnsWqlyEIDu767/7j5wA+dvWz06NXWjaXyVlOHI96mSU46jYl8chhWuAJMnv5h+r76/Bv1et9NuNRsLa9VKuVQs5HPZTDqlUaIqsoRFgedY9Pry/KSVYEmguKiwwO/zetxOh91mtZhNRsSgpxLO1ssja20x49ghv1wdZdpmxnb27nHm7vGJHsJ4ezDhCWIsbjSR6pV1Llh2EFBZdXp6Wmp0gRXa0mxiW+EqLmg05dG4Fqq0TUYSmFnCH7/nM1kaJIwe+v2o3NIGxLo2WAE6hJiUCZBTOZVBYfmgsBkndq6Fv1Qw4QNj0rNjWXXHZBOinll8GfZzJytoDySkxoNJWx29zw1iTC2g7XXotweBMJysMW1ga/Alf5MiaEQEnfH8PdGeBNtsbX0i7HZsynwkhdB0f+GC2c3UOu1M4FgO8FE+i+JRsZbGg2LyRyX5lSAJ44uQVwyWEqqJEIEX5UEoRLvNSDEyUSZ92jbCqsVKjUFvMGoQkjSTXEcQZpCYV1CIGwolM1RNGImqM8xYTB1eRc2QN+oaCMLbW35JZmiZXT070sSBOBQnJEX8jHHy19L2BwJYCO+5mEKaxNpk4BvGM96ibRDedvFAY9hrMZ46CVTmZNVuvOKBcg3WLtfymwsG/YfhsF9cXkynXWUy7rlbM0yDMJLgyhgsh4kiKTM5ORXaFdG68HDDq1HoXa8nCa8shzx3rp6usue9HGk4rvsantfMnT0evXY56GhpLh/kMVDYYMHdaFnBUNlDDqj04pKKNek22lVUdrW/V9jJcWH+lXFlGVVW7DP76iUS3U3sYPUCTvACMzdrsiGdGMuA80H/GFdcUeutRjwngnhPNnYdEmgEwQlq8MJmFY45F1pFpk1VhnH/qtMejbN41793JQzBY0llL63a4WmRVvfzyll2mvboQe+rwGBV2U2ET0ZHpAqYn2Qy38eJlsrYMVRGgCK3ybpmGT6rRd0pvrtTWbrP1JVeJIvFYLWyAHzgVaddHIgJ7Bon07OJzntssX6u2VCYjDyPAe30TWq4ceTaVeUkeVgcvjQs6DBXSwf4VoKzKeFEHC1Dl0lCzmxMkGh+tIhWLPfl6u2OhNEoxv6haHLI6zhsd/3uCJXdRS/JKefzOBy1OB48yfklxJOk1OMHfMfMtEd6UmsycZRGJ1vvewZBh+Ukc+sCVN7dqz2OFWMtBD0ETvo8YUwdiSVxIKw6YxHnKAaKkSV519lKtQytU+eCcVe9Vx826bWQl7Q4asMAKlgYJTGmV+xWkKQCrNAyUPTOhoCiAHwpA5lghZFd8xiCxqHzwQTbcac9pxVoW5xFI7AatpiCA9zytmIXBGMDUILiVjYEGne3qb3MtyeN6KGxC50t6U49cA2N0uzcxSXNxopUUpea2k12BUqwB7YbHkZOGLEYsuPtPBwnfG7sswRup0554k6Tn5UABUGORBkO0awzjEcW3BOh8iuxUIvylW4UDNkdxDEiks4yDxJIyXHUoz3I6tgEzIa2HS4hF5VXc8xClX7TXGIR0z3pI+sDHLhQnShPCEKpOQtRYmcqAC4U5RAmpDkxlFHZ6sinQ6gAtHxGJPaH2ab70yGzZGSbZShemQUBA+atdAUVhn1zUxWAEbeQowZVqIpXtqMMmQHHq1SnKV6Al226P4HjK74FTE5hP2qlqXdkmhyOLZmcPQPuES327KnGHxvWla3g2O37JCVrJkLRa1S32I+gxobGAXplvuhn069E38bBfEggGCzuA4YmCAmQpQiM418JoBnc2xBrZCZoJDh/NBpWnroy4kcqLifq0vcEsMN/JIEypJWxbe2LY9Ookuz6O5Uuw5jUJd+L8QEEwrMv6WSvAaRt4uKKQJGYWelc4AFO8wOmB4I0CyOmcm62ZaMx2g5+cIhtN5A1dOIztsVZDhEc0OmkyrEtkxtnGuq5/IIvvQGb3YeBICVCY13XkpArWpkJuEnOpCKO02wJdizI0qv+7trGkhpEVz4VbLNNN8iN1FwJ4MAZbjzdZMbeCY4MYHd9Ga921zY1yTnW0nrX6Iv8iQU3n9Q45wYTvcMcecTNmMtmsuPvVmAPFUso7AGcK/hxYqxd3WVg1bRDGiHLVTrmH7ziNYAwi8uHChWNeXnghu+0VZopTMODRHWKzFZ2Ui8eaw6HVXYIJ/x8gbnJtjrAqLvQ2Hf/mxwAobruGMf2C1GWt2CaPds2ylHWMCcHw4f9XX0m3wFQ3v8JqRQzGne+tH8dCsM+vuSUX+ja37WuvPN28LhqSm8T1LAIku0Y9GiH3MYeRzlPZYe00zv/GmO1IDmafBxPMq2FSyr2mD0CaLf5PWOYEFQm5Pj7AdhuugJnrnDys3t+yUwpLS8kVq3Zm2wH99Vr4hQnsZyDzqmMmXFJSUkH0udPiByZDtj8G5l1BPIIxBesbX6VTreJfTwwaOAwf+mgKGmgyV85uoRB6QdimwTwDcZuBpX0bgffplKX8oBUgmQDLEo2iyfpydJ6jiHuN6EJdpruE1zgxHbcppcg0Kt7tln0IehySaw98IZ1GdXAjgSCkhiUKbpU61plx6Kdw8OZy4NRkkNmKFFozS8/MKzrNSArA+pkgCwHMPg1MOpUgJ6rg3ZFABTeXRIecIRBcgUO6K5CgkFV1GG0VRxi5yjwgkGsgtmCl1G1I0SaiXVJV4tgftVYY36M8aCokWI+ZVHnkYJ4UrPusoXsIJvLKwR3cIoTvVbIL14mAOJfIFETDFCBIKAgTsOPAjSTpY7zRt/fFS/TqaG+PlCjK4ITAKvQokKJ+arasna/UuAWXuzSIeJ9Lsh53yrMrUdf+AztmaoUkXNVf0eSApHsHe5XWBN1WPSRgiX9oCO574Cjge7JlSa7TrdGsNp+OZ7KVpMS01ZhV66jieVEFog5mzvEEtsksjHNDjGzXGKDVrlnW7m6M72vxwubwWp4nh8cKFWmKQmBN0S3tLfnffDorSa15qR6QM8u8uwnwgYYBY+EUnu3Fy+X3D0iULlEK18M9Og7JYYxbGbVmz1UaNMMn1M3TDmiPo/SGPdUjcwzQJe9NNgyRqKS7CTCZbkKlILWV0AXR45zHVONCK10PdNuXZjqjBlQj9ovwc2U1AVUwzJ4WISCCyLMDsiAXhZDEYMy2fhwW/iVdvFCXciTy1yahMgguRpDmX0KKPIYcvBwlp2pkChbg5aI+jF9owCHhAZK1XW5dSUeW2k62mZHLsNHqc+DNCS51CkYNaJLY1gtE6+IW7jC7coSpkxG5jEDiR68V9dTAHFfOhzgMQgf/LgirCbFNoyUi24jWfTPiUNKJH7hHtfS0aIhCYgR3pMZx9I4J+pZt81CNfAdptwQFoBeZq+leBz2NWC5sJFcJpwMVBJUbQXEfWYMsEjPZAdp2O8aoKE94S50uLbDG1rYpoRjE25dU3p9tgeM/YURTobeIgMG52EqLrPG8cIfAh6Bz4pHK8E+9/pmwRXJUD1mXS673oNnzbPyCM2eVBkhMNyHrr/KKIyLbDu5pKgLicJsNcrqwApox4y2XCVZ/1ZLxmOZGttyaeSYk4LdNFhy3I0Tt36n4+RYATg9erKtOUIn6rCIlz0up5Z8YKW98EirGaiFeUPGOdT5V6I63G6IK98QlznYBNkQTGGaEnsoDURXKVISPLxgUTZecuigcTCYxk5EZ9sLdkZiYD8scrZINfeqAKfzJ6hJqTXtFrzZ0gmIvvm8nEfKDFYCLwzIZlc5WJelStbCNhGq8eAxi7IcFoNlpcwuFdxu+eu3g/DYOACB5C/feHYd9uS7W2P5GAECjMIhFUWf9ndBm0sR1VbCDvXJV7jTSyo0GNBaJcKFbys8pJvOwAuDoLVp9kteaSGdWcu5pNs5ih66ThFQzg9plTf03k5vjZ43mLG7MUIDrU0GujgLU64sC6/YtH9Aj85mWUxzK+Ij4Lmi6xZuDHvA0tfyXLGy5blIg4yUJczMfSatuU/Yps3R9S59gQcJTYmx+5X8PHr9B5xMnjtgBzVFYxHGpC6UPWHPmcD7IRS73Do1GSwqckAsJTiPNxBdjy+xiivNZghl5TGfaw5NSEi/4wbVEg8j+huj60DGr5LVfzwI+mAjocNOQxGiD7zUHtzKNCIKlYh0JLRhqtKWIR/YLj/EsG0oodvwhZFFqYl1Jqnl745VCNHCN+01EuqoI1rERl8kxfcAG6tZLQagi4RrZ3GwTL+y9v5Zay6NA7Yp22tg4KS27x3odhI2ba62jgrdnuNdhiz3JS5VA3TYTmzsbxCXBGeAyJZdIMV97yvWTeh4dS0bjh6TE8Dg10abgdBAfLS+haYy3eYJDQYv1hRMvdpuclhZ8VC5duP/JHJBwGGXIikHlgGsY4CDU748OxbCrOjSyEu6uqq2awnHluDRPdeG3IG11MnfYlZo4xu6nmtj0hY4lJE3PCd2GB8zKW8pFByrgy5Fgmul4X0FCAju29KZdlQht13KncHO0hELyxZXJYZhHnA4GWwNdc5xH99dv5fv8bwgc90W30E0gL43FaAq6UlZ5aLrKRlqfY531Fq4VOjnncRm/GMmyUDyFNrxVUAkyXJJwfkVpC10wWsUmWPcJyEBhbDQrxUKSXWuKvSyqjeuqBxLOvr2tk4Ndtm+8VajSKexMTa5LO7HkXB881PTJqnV8k8KGPv9lpkA+yO2f+vHHxtPcbPzpfQuwaD9uXhbow3jg6kUgzCrv/2vRdCrznLPTrdXwrxHmwqVqSRmxTSALhdd2H9Om975q+/7i2xkfPyP+fJUdR/l0sWs2vfLShRUyNbJR31QP+FGXECjlMXHBeuP5eOOrb+Ic0FA7x+nlAsHz+lE4IZ4Xzecc0M1A5NB9B3loQIFk+TAsTz2HriOKIwIvw3skQYDn9LVSpUrPuRgoIZlq7TOZk2Jx45c06uJuy6juVGj9aTX1uF3BhBSy/e4MVeF4i6cDLdwSw05ebAlX/ddaMCE0uE2dbmlQYNY8twz4HFM83rnSq17rRWrTURw0wacHMFyxSY0sA63QTYJu86HjtDO+XSz6Jc/yjKmnuRIR774nsvkxVwUTYxOSwJtnKfKfe4lHy6V00GrbdzOPaqAi0MOmg5Fwc7S/QzVD8UMObL5V1kweCx92bFjGVa2yGqEHNPy2jJ+NgH51GJ+QVkNi76JqTMGa0feAXh4U87rDmEsViunULQsw6vp5TgmBwhiyLG6kbJhNNA/9Lr1bKindm/aHTKJY4R65uncvs7tAswIUl7yATsLPKw+9/IKWal/DLmP7y7xxCplVoTpaQ/6IeS/qunlHPQBINWsZ9Jz1r2OPQHtmzZ4uUXV8dkvyLCG+WfQGb/FQ3jgs+2Dnx3Oe7R73kDTm7WXLfWXIXyB3tH4t0deLr5ZePnilSVvMt+am59ce3EMbFdgfjHUTYp7+kMemGv10riZ0mKawCEtGixf+pVj2u0XSWXCtat2/+C8bnGLIGgHlkvgxXjHIL88JOq32cytCMUpOZzDwl+V8p4KKiyppBgN1HKxGOZMXAmcWb3FDn4dFoG6SUrLPn/wjdpaY96+5bTvmH+hStdls+s6PeE/Vl/Y9/7RuRv92yBvrde66KoEjK/OB3bEO4f4FencylDchcs9Ivj1HlJJlkirKaZdAr8NJqSKIoWqSR9DZslo3vGC0tkxIVA6WTlZZKUJIv9OP6gLHyCgjzX0Uh+QbYeqCfzSqnDreOVwjXF0iUEqHqocKjsx3F+3uz+g38/gdLw8zEuENWcQel738pF//aE7nU3t4OSemJ7xjW1czYJpeLJychxvVRsdG8STVX0Leb1ccGKeINEFjoZATnryFCt1KiN39tBlOUNReT4C7Ih3DAu6FLFaSUU7gdMxyK8MCfttNmPOYjt7gbicgiDUMrFYmDBxxRJxjDY1tgP7Wvb6S7fW1pa+qe1btvm3eBepdF12m67TT/Vu8WeMsejPKScF+mFdo8Wia+gXB25fnvGnqIfKnWazlYVunALvz/edvtVdZkv6tP+Lri7WNVhNW7xA4vz/Wo35TmHtSPbLXzTi3nrs1SYPxmx+oWnYj9tAjAuFKUyMsFwrh7csbt8k8KSXZrS892/48L93f07qv0w0t4/KjnjHKs76HGtbH1MjM2M5hJxvTJjC5CKMicbUQ0KoqEsYkEUIx7LslyowbIk5k0jIbXRnFKYUZby1OpEALuoWgl+mX/o1/pdVYDR+9I03Ni6vHO2sDgdL7T9852jZ8o1b3wA83tEGzFI5bmkl9yiY+dPRmutL+feXBm4t5d5aWvrV0boLPuxFH5gzddyK6mu7RT95k9GY2ImQlrU/l+c9lQPU7Ma878L/bBP/u62C8V3JbMDQXjfsuuMXaK8aPvzeD3a0aE/I9GoDuxD/FcWwuI2kaOysa1S+FispoLD1TAZVF6DZ9+h2IAQS5b5I6GBnolSsUiF4laaGAgOVqgnQ7Lt12w2sLNr3kMGOSPtkerWeI/bWywNhZK7+2g/dRjscIusN5DLxzHlpn+tW98Bsq43KZPBR49jEiQK2y8cUs82EByWmerpaFs6124NXZqkRW3kWaI/VNkjlkaIiZaRBorZFNLpup1PX41Orjp0OlSX0xvauOGLlOZgsDwSzXJPL48I4FIZYnjZAFetcqDP02O3seKHWibRAzxHWelMO");
  p.push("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");
  p.push("5s2/xKHIUURHdZp55TXN5bmhnReUy3JPuz6FIuVwf92G2dD56d4Qvmg/aS1LjuBAKBw3K8Ora5ZfGD4iy5sp4daT2YKlrN/a0xi25ct8ourDef/sDC7ilxaFPfwGorA3m2CibHLwvs7SeuAToAHKrlErm0aGGsNAI1DzSdT8kqARXMM7QgNwAoDgQI1AhkAAcJcDNQcCgQyHJxdYTZpwaEa4cyUA38T1cqtW9Wunxv+TNjbxnUYd9FVWsd8fj7WV89nZ8FdGxczfETVm/qKktvGX+KBoLhSMJmXupvTdwUJOswG+zCgfv9wgONAsGBbk8PnzHX7olqKEP6uqvuqfkzI3KSfJTyiQKmcwP8bhmrDw2aoSOuoaKoPxeCmU7IyXpqjc993fjwcmPKuyM/PzQ/zinNrm5vB3RAWRwdmVzR1fDRUOtPglXJGaAed40OwewD4OJg6S74yF5mv8+NyWVPnn44hWVWG+/Gj7BcRgITrQzUuFOnhmRxbgo/KdsVCOll+P6j3UdUkDWLmQLXiCKQ1yEoonx6qbN0RYvGf4jJ6kXeEQbRGItlPAFNmPX5+6fFFn79xUqmmVN6fDXH4ntkStMTPUU9BolK+m+BIvTKkkQJRXk4hsEWFuG0HuXwR+rofAy4kuN5tIPinCIQ5jE8Nbpk2RCHNy8wIuI2yLHK1c2qobOdiIEIdI1igJHsG3kcyO4oZjnw9r3z8fnX4MdX+7muF1u07qpZJyIalmmrPF3acL3rsZ5wInfIUf8BP+wN+qUSz5vQ3mXgZxzxa4Hzhf5F9zbmYxR8H+6AjzIPjoIj/9ln5xLP8sN1lomVvmNWhW5qC8ndkqH1S2Kudk+VZ2q7V1a+sv+b/44oEinu3iN3yZlPwI2ws23spdAR8lrLiVF+Ma+n6PoVxfSUZ8Xvn+2TNYun+El0X5VYGPw0ImJBx/GlGVYS8+MWlIn8knmU9N+tQYCZMW2KPAKVgcb27SO6i4AoJwA7sFAA==");
  return p.join("");
}

function getMontserrat600() {
  var p = [];
  p.push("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");
  p.push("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");
  p.push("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");
  p.push("xeULJHqPQAeVnOH4hP4Eoisfvwr7CxVaPWhQ27slRxOKajg16FrXlyriUZPCIw6AFB7X5VN5QkrBlqDN6qBGwABaw8iEZCyQ0QcYgax+kNVYwAjFsA1pAI4ACAVkBBYIBAAfFJAVEAgsMDcVrk6m0/xVgjVaLgwE9nbjuuWQZ+X/WeuhhlTqR4+lFSf5SwFpfeg2uJRSHmKIqh7iSE3dlWcChIIVPk8U0dKgvbdSLQx0IwFHU6pmXYUrXQtb4lyzKc8X+h0pQV4sq874Pzfl3HBuKEQuHBFLnOfv83Va/Ea1yP5UNuaJbzulZZZ8WL75qeVTnwB0em1zTzYVpoT19cmurswQVUGgui7W1X9sqvAsSnbwJWqVrCKQrus8Tt54aYZa1rbIE8L8hk5EXJtwdYci2ISX6bqGzhSiv6p7WKRf4PRiMyGqlrUtcgWvc/OEQ+7YlL3mXzhCICoJqY9ccCrs1Mb84IJ7SQD2bXrQDd0NjUwXNRyBPmFnxV/LWHIb4lB+fnfK4kl+ZgPWo4N0QhcCgjRXJwkVfhkthpPSruIkVOFiikZE+RsnpPhwAnJSfBI4j8i5hCIO4SYcGw/OwikmFqoeO8IZGFWHsXF6LSdUc3yNxCnHojimErXFaGX11Ral0g9tUccUA6KsWoO62vw986bEcRM5uen2m4S9CSK3cNeQOjFVJESZOIqHQbApCLUBu1qHaVOHt90b+OtDtNtxSwY+GgW4K0zmZ+/8dfKQLdRhqgRlrOKx7R5bdmbPze4arOOpnOAyPtq7hibC4i3z4Dj9oc/FkJ9g+8AEft8B6E2hBr8KZtrCmcrGcHsgmejj+PcfPmBp1wSfB+VXC99FITMn0x0urKJHH0wZ5QfIPpQ+mvKH7UNTJvvGoShevV3XlO9RKQUEvjbcDgAAAA==");
  return p.join("");
}

function getMontserrat700() {
  var p = [];
  p.push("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");
  p.push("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");
  p.push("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");
  p.push("Fi84Z/Gf+QAFa1YW+/6jNlOFTwuFRcWLl5SUlpVXVFZV19TW1Tc0NjW3tC5ta1/W0dnV3dPbt7x/YHDFyqHhkdFVq9esXbd+w9jGTZu3mEdjrrcFHK4w9rayu1n16X/iT930eEXh57Ykm52XuV2PC9p22fm4qscuz9fXy0W2RnM5ad3LAzD3FeCDur9Zx/5IfpgcqTxnnUZr5xjuRLFNi+8tDrQUGQsFE7kEBXOxrdmq4Bc8UVnmZ74BAqgiIakC4RYJ7QAhkPgOiT8EhOAEz2IG4AaA4EBC4BaBQKAdDgAHmggE5k2aDZR1mJ3H1as0cMtqrvsBBo/EP591unyHui92UzHL7wFUz6NL8LuhnCwfp06WmVGb+Foe9DHNZYQQdfIefiCTRG4BwHAoL7s0LZdgYJDeN2Zc3t7WUuGHUlV+/m6Uqdj0HVWoHaOvBBn7LrsOi0+oFkLNfNvEaYfcuhK7+T/aKmrVcQaFS6NT0pgP8bnK33EMPk7Bh0z57YTsm8KI5ZawkjhPSXNyOfGYvcF6DhU9aZZhfKyaiIJ7jWiRoAI0YqJJFxA5hajSz5rSthhvpqIJjzlV9KRZmjGVzYxDqmjk3ugAtuKEAya7hZqTJrVa/mDNveq6ODcMcSaSIRBNooDpw3y+shO16JWWajjKru7mYZjlPdgSANfzwLsB4eDKZSlf4ikm1aDFpOVDEREjQsJ2BIR/0HyCG83DW4+LgwgHG2FjBrAwJ9HMIogw0B4dBR4NVROhFnqUwrIIuSCCgUeKEBJNEVRepDCfFgxESuHLHzBpW/+BCOX/88qFK/OW37NLsE3g4W/jeQQGnoG9bVO/tK31m4Y27BBWHdITurGP9MOmc7dt6zfk6/oV+bLebeinMZxwFmxjlGHZsKChR8sIDNNCkfkueoj8APQUaF5CTNBoHXKyy6q+XKJfNcSwg1klJBPSmCN5GHr3LsDXuCTRARd8S6lHdvk5cSQz4UEX6vzGXWqfTEzroun3GPQ7paf+jtC8e21zX4JsrZFdC8LUP3B4DzD8jmER1yIRAh8QXgpq6o2UJstAPTdaH9SCMVJcCKLplqh1FLkIAtg1wDYDAAA=");
  return p.join("");
}

// =============================================================
//  CSS — self-contained, uses inline SVG icons
// =============================================================
function getReceiptCss() {
  return '<style>' +
    '@font-face{font-family:"Montserrat";font-style:normal;font-weight:400;src:url("data:font/woff2;base64," + getMontserrat400() + "") format("woff2");}@font-face{font-family:"Montserrat";font-style:normal;font-weight:500;src:url("data:font/woff2;base64," + getMontserrat500() + "") format("woff2");}@font-face{font-family:"Montserrat";font-style:normal;font-weight:600;src:url("data:font/woff2;base64," + getMontserrat600() + "") format("woff2");}@font-face{font-family:"Montserrat";font-style:normal;font-weight:700;src:url("data:font/woff2;base64," + getMontserrat700() + "") format("woff2");}' +
    ':root{--navy:#0e2a47;--teal:#008374;--light-teal:#eef7f6;--gray-bg:#f8f9fa;--border-color:#e0e0e0;--text-dark:#333333;--text-gray:#666666;--red:#c82333;--green:#28a745;}' +
    '*{box-sizing:border-box;margin:0;padding:0;}' +
    'body{font-family:Montserrat,Arial,Helvetica,sans-serif;background-color:#e0e0e0;display:flex;justify-content:center;padding:20px;color:var(--text-dark);-webkit-print-color-adjust:exact;print-color-adjust:exact;}' +
    '@page{size:letter;margin:0;}' +
    '@media print{body{background-color:white;padding:0;}.receipt-container{box-shadow:none!important;}}' +
    '.receipt-container{width:8.5in;height:11in;background:white;box-shadow:0 4px 15px rgba(0,0,0,0.1);position:relative;display:flex;flex-direction:column;overflow:hidden;}' +
    '.sender-block{position:absolute;top:0.52in;left:0.59in;width:2.58in;color:var(--navy);}' +
    '.sender-logo-icon{position:absolute;left:0;top:0in;width:48px;height:48px;object-fit:contain;}' +
    '.sender-text-content{position:absolute;left:0.62in;top:0;font-size:10pt;line-height:1.2;}' +
    '.recipient-block{position:absolute;top:2.18in;left:0.58in;width:5.05in;font-size:10pt;line-height:1.16;color:var(--text-dark);}' +
    '.recipient-block strong{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:10pt;line-height:1.12;margin:0;padding:0;}' +
    '.header-right-meta{position:absolute;top:0.52in;right:0.5in;text-align:right;width:4in;}' +
    '.logo-area{display:flex;align-items:center;justify-content:flex-end;margin-bottom:10px;gap:15px;}' +
    '.logo-text{text-align:left;}' +
    '.logo-text h1{font-size:21px;font-weight:700;color:var(--navy);letter-spacing:1px;line-height:1.1;}' +
    '.logo-text span{font-size:11px;color:var(--teal);letter-spacing:2px;font-weight:600;}' +
    '.receipt-title{font-size:29px;font-weight:700;color:var(--navy);margin-bottom:10px;}' +
    '.receipt-title span{color:var(--teal);}' +
    '.content-wrapper{padding-top:3.44in;padding-left:0.5in;padding-right:0.5in;padding-bottom:0.3in;flex-grow:1;display:flex;flex-direction:column;}' +
    '.content-columns{display:flex;gap:20px;margin-bottom:15px;}' +
    '.column{border:1px solid var(--border-color);border-radius:8px;padding:15px 20px;background-color:white;}' +
    '.col-left{width:55%;}.col-right{width:45%;background-color:var(--gray-bg);}' +
    '.section-header{display:flex;align-items:center;gap:12px;margin-bottom:15px;padding-bottom:12px;border-bottom:1px solid var(--border-color);}' +
    '.section-header h3{font-size:14px;color:var(--navy);font-weight:700;}' +
    '.summary-row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0;border-bottom:1px dashed var(--border-color);font-size:13px;}' +
    '.summary-row:last-child{border-bottom:none;}' +
    '.row-label{display:flex;align-items:center;gap:12px;color:var(--text-dark);font-weight:500;min-width:0;flex:1;}' +
    '.row-label>div{min-width:0;}' +
    '.row-label small{display:block;font-size:11px;color:var(--text-gray);font-weight:400;margin-top:2px;}' +
    '.row-value{font-weight:600;flex-shrink:0;text-align:right;}' +
    '.rent-summary-row .rent-line-text{min-width:0;max-width:100%;}' +
    '.rent-summary-row .rent-row-value{margin-left:8px;}' +
    /* Rent address is always two clean lines: street on line 1, city/state/ZIP on line 2. */
    '.rent-summary-row.rent-address-two-line{height:51px;min-height:51px;max-height:51px;padding-top:6px;padding-bottom:6px;align-items:flex-start;overflow:hidden;}' +
    '.rent-summary-row.rent-address-two-line .row-label{align-items:flex-start;}' +
    '.rent-summary-row.rent-address-two-line .rent-line-text{position:relative;top:-1px;}' +
    '.rent-summary-row.rent-address-two-line .rent-address-line{display:block;max-width:2.72in;white-space:normal;line-height:1.02;margin-top:0;overflow:hidden;}' +
    '.rent-summary-row.rent-address-two-line .rent-address-line span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '.rent-summary-row.rent-address-two-line .rent-row-value{padding-top:0;position:relative;top:-2px;}' +
    '.text-red{color:var(--red);}.text-green{color:var(--green);}' +
    '.totals-section{margin-top:10px;}' +
    '.total-row{display:flex;justify-content:space-between;align-items:center;padding:10px 0;font-size:14px;font-weight:700;}' +
    '.amount-paid-box{background-color:#eef7f6;padding:10px 12px;border-radius:6px;margin:4px 0;}' +
    '.balance-ok-box{background-color:#f0f9f0;padding:10px 12px;border-radius:6px;}' +
    '.balance-owed-box{background-color:#fdecea;padding:10px 12px;border-radius:6px;}' +
    '.detail-item{display:flex;gap:12px;margin-bottom:15px;align-items:flex-start;}' +
    '.detail-item:last-child{margin-bottom:0;padding-top:12px;border-top:1px solid var(--border-color);}' +
    '.detail-text label{display:block;font-size:11px;color:var(--text-gray);margin-bottom:3px;}' +
    '.detail-text p{font-size:13px;font-weight:600;color:var(--navy);}' +
    '.receipt-confirmation{display:flex;align-items:center;gap:10px;font-size:13px;color:var(--text-gray);margin-bottom:15px;}' +
    '.next-month-title{font-size:14px;color:var(--navy);font-weight:700;margin-bottom:8px;}' +
    '.next-month-box{border:1px solid var(--border-color);border-radius:8px;padding:15px;display:flex;flex-direction:column;gap:12px;}' +
    '.next-month-grid{display:flex;justify-content:space-between;text-align:center;}' +
    '.grid-item{flex:1;border-right:1px solid var(--border-color);padding:0 5px;}' +
    '.grid-item:last-child{border-right:none;}' +
    '.grid-item h4{font-size:11px;color:var(--text-gray);font-weight:500;margin:6px 0 4px;}' +
    '.grid-item p{font-size:14px;font-weight:600;color:var(--navy);}' +
    '.grid-item.total-due p{font-size:16px;font-weight:700;}' +
    '.late-fee-alert{background-color:#f0f4f8;border-radius:6px;padding:8px;display:flex;align-items:center;gap:8px;font-size:12px;color:var(--navy);}' +
    '.footer{margin-top:auto;border-top:1px solid var(--border-color);padding-top:15px;display:flex;flex-direction:column;align-items:center;gap:10px;font-size:12px;color:var(--text-gray);}' +
    '.footer-line{display:flex;align-items:center;justify-content:center;gap:10px;line-height:1.4;}' +
    '.footer-support-icon{width:26px;height:26px;background-color:var(--light-teal);border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0;}' +
    '.footer-links{display:flex;align-items:center;gap:20px;}' +
    '.footer-link{display:flex;align-items:center;gap:6px;}' +
    '</style>';
}


// =============================================================
//  BUILD RECEIPT HTML — inline SVG icons, matches v2.html exactly
// =============================================================
function buildReceiptHtml(d, pageOnly) {
  var lc    = d.propertyAddress.lastIndexOf(",");
  var addr1 = lc !== -1 ? d.propertyAddress.substring(0, lc).trim() : d.propertyAddress.trim();
  var addr2 = lc !== -1 ? d.propertyAddress.substring(lc + 1).trim() : "";

  // Mailing/shipping address for the top recipient block. Falls back to the
  // unit address when no override is set, so non-override tenants are unchanged.
  var mAddr  = d.mailingAddress || d.propertyAddress;
  var mlc    = mAddr.lastIndexOf(",");
  var maddr1 = mlc !== -1 ? mAddr.substring(0, mlc).trim() : mAddr.trim();
  var maddr2 = mlc !== -1 ? mAddr.substring(mlc + 1).trim() : "";

  var leasePeriod  = d.rentalMonth + " 1, " + d.rentalYear + " - " + d.rentalMonth + " " + lastDayOfMonth(d.rentalMonth, d.rentalYear) + ", " + d.rentalYear;
  var notes        = d.isLate ? "Late payment recorded for this month." : "Thank you for your on-time payment!";

  // Current balance is calculated from this receipt so overpayments stay negative as credits.
  // Example: rent due $1,915.00 and paid $1,920.00 = -$5.00 credit.
  // This avoids spreadsheet balance formulas that may return a positive absolute value.
  var currentBalance    = roundMoney(d.totalDue - d.amountPaid);
  var hasBalance        = currentBalance > 0;
  var hasCredit         = currentBalance < 0;
  var balanceLabel      = hasBalance ? "REMAINING BALANCE" : (hasCredit ? "CREDIT BALANCE" : "BALANCE DUE");
  var balanceClass      = hasBalance ? "text-red" : "text-green";
  var balanceBox        = hasBalance ? "balance-owed-box" : "balance-ok-box";
  var balanceDisplay    = fmtMoney(currentBalance);
  var nextBalanceLabel  = hasCredit ? "Credit" : "Balance";
  var nextBalanceClass  = hasBalance ? "text-red" : (hasCredit ? "text-green" : "");
  var nextBalanceDisplay = fmtMoney(currentBalance);

  var nextLateFeeDisplay = d.isLate ? d.nextLateFee : 0;
  var nextTotalDisplay   = Math.max(0, roundMoney(d.nextRent + d.nextExtra + currentBalance));
  var tenantNameStyle    = recipientNameStyle(d.tenantName);
  // Set only when the tracker has a different rent starting next month.
  var rentChange         = d.rentEffective ? roundMoney(d.nextRent - d.rentDue) : 0;
  // Keep the Rent Amount address in a clean, consistent two-line format:
  // line 1 = street address, line 2 = city/state/ZIP. The row height stays fixed
  // so the Account Summary box and the other rows do not move.
  var rentAddressHtml    = '<span>' + escHtml(addr1) + '</span><span>' + (addr2 ? escHtml(addr2) : '&nbsp;') + '</span>';
  var rentSummaryClass   = 'summary-row rent-summary-row rent-address-two-line';
  var logoSrc = "data:image/png;base64," + getLogoBase64();

  // ── Inline SVG helpers ─────────────────────────────────────────
  // Badge: colored circle with white SVG icon inside (matches .section-header i / .row-label i from v2.html)
  function badge(svgPath, vb, bg, sz, iSz) {
    return '<div style="background:' + bg + ';width:' + sz + ';height:' + sz + ';border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0;">' +
           '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '" width="' + iSz + '" height="' + iSz + '" fill="white"><path d="' + svgPath + '"/></svg></div>';
  }
  // Plain inline SVG (for detail items, footer, confirmation)
  function icon(svgPath, vb, color, sz) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '" width="' + sz + '" height="' + sz + '" fill="' + color + '" style="flex-shrink:0;"><path d="' + svgPath + '"/></svg>';
  }

  // Icon definitions
  var iDollar    = badge("M160 0c17.7 0 32 14.3 32 32V67.7c1.6 .2 3.1 .4 4.7 .7c.4 .1 .7 .1 1.1 .2l48 8.8c17.4 3.2 28.9 19.9 25.7 37.2s-19.9 28.9-37.2 25.7l-47.5-8.7c-31.3-4.6-58.9-1.5-78.3 6.2s-27.2 18.3-29 28.1c-2 10.7-.5 16.7 1.2 20.4c1.8 3.9 5.5 8.3 12.8 13.2c16.3 10.7 41.3 17.7 73.7 26.3l2.9 .8c28.6 7.6 63.6 16.8 89.6 33.8c14.2 9.3 27.6 21.9 35.9 39.5c8.5 17.9 10.3 37.9 6.4 59.2c-6.9 38-33.1 63.4-65.6 76.7c-13.7 5.6-28.6 9.2-44.4 11V480c0 17.7-14.3 32-32 32s-32-14.3-32-32V445.1c-.4-.1-.9-.1-1.3-.2l-.2 0 0 0c-24.4-3.8-64.5-14.3-91.5-26.3c-16.1-7.2-23.4-26.1-16.2-42.2s26.1-23.4 42.2-16.2c20.9 9.3 55.3 18.5 75.2 21.6c31.9 4.7 58.2 2 76-5.3c16.9-6.9 24.6-16.9 26.8-28.9c1.9-10.6 .4-16.7-1.3-20.4c-1.9-4-5.6-8.4-13-13.3c-16.4-10.7-41.5-17.7-74-26.3l-2.8-.7 0 0C119.4 279.3 84.4 270 58.4 253c-14.2-9.3-27.5-22-35.8-39.6c-8.4-17.9-10.1-37.9-6.1-59.2C23.7 116 52.3 91.2 84.8 78.3c13.3-5.3 27.9-8.9 43.2-11V32c0-17.7 14.3-32 32-32z", "0 0 320 512", "#008374", "26px", "12px");
  var iCal       = badge("M128 0c17.7 0 32 14.3 32 32V64H288V32c0-17.7 14.3-32 32-32s32 14.3 32 32V64h48c26.5 0 48 21.5 48 48v48H0V112C0 85.5 21.5 64 48 64H96V32c0-17.7 14.3-32 32-32zM0 192H448V464c0 26.5-21.5 48-48 48H48c-26.5 0-48-21.5-48-48V192zm64 80v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V272c0-8.8-7.2-16-16-16H80c-8.8 0-16 7.2-16 16zm128 0v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V272c0-8.8-7.2-16-16-16H208c-8.8 0-16 7.2-16 16zm144-16c-8.8 0-16 7.2-16 16v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V272c0-8.8-7.2-16-16-16H336zM64 400v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V400c0-8.8-7.2-16-16-16H80c-8.8 0-16 7.2-16 16zm144-16c-8.8 0-16 7.2-16 16v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V400c0-8.8-7.2-16-16-16H208zm112 16v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V400c0-8.8-7.2-16-16-16H336c-8.8 0-16 7.2-16 16z", "0 0 448 512", "transparent", "26px", "14px");  // used in section header - gets special style below
  var iHouse     = badge("M575.8 255.5c0 18-15 32.1-32 32.1h-32l.7 160.2c0 2.7-.2 5.4-.5 8.1V472c0 22.1-17.9 40-40 40H456c-1.1 0-2.2 0-3.3-.1c-1.4 .1-2.8 .1-4.2 .1H416 392c-22.1 0-40-17.9-40-40V448 384c0-17.7-14.3-32-32-32H256c-17.7 0-32 14.3-32 32v64 24c0 22.1-17.9 40-40 40H160 128.1c-1.5 0-3-.1-4.5-.2c-1.2 .1-2.4 .2-3.6 .2H104c-22.1 0-40-17.9-40-40V360c0-.9 0-1.9 .1-2.8V287.6H32c-18 0-32-14-32-32.1c0-9 3-17 10-24L266.4 8c7-7 15-8 22-8s15 2 21 7L564.8 231.5c8 7 12 15 11 24z", "0 0 576 512", "#0e2a47", "24px", "11px");
  var iClock     = badge("M256 0a256 256 0 1 1 0 512A256 256 0 1 1 256 0zM232 120V256c0 8 4 15.5 10.7 20l96 64c11 7.4 25.9 4.4 33.3-6.7s4.4-25.9-6.7-33.3L280 243.2V120c0-13.3-10.7-24-24-24s-24 10.7-24 24z", "0 0 512 512", "#0e2a47", "24px", "11px");
  var iWrench    = badge("M78.6 5C69.1-2.4 55.6-1.5 47 7L7 47c-8.5 8.5-9.4 22-2.1 31.6l80 104c4.5 5.9 11.6 9.4 19 9.4h54.1l109 109c-14.7 29-10 65.4 14.3 89.6l112 112c12.5 12.5 32.8 12.5 45.3 0l64-64c12.5-12.5 12.5-32.8 0-45.3l-112-112c-24.2-24.2-60.6-29-89.6-14.3l-109-109V104c0-7.5-3.5-14.5-9.4-19L78.6 5zM19.9 396.1C7.2 408.8 0 426.1 0 444.1C0 481.6 30.4 512 67.9 512c18 0 35.3-7.2 48-19.9L233.7 374.3c-7.8-20.9-9-43.6-3.6-65.1l-61.7-61.7L19.9 396.1zM512 144c0-10.5-1.1-20.7-3.2-30.5c-2.4-11.2-16.1-14.1-24.2-6l-63.9 63.9c-3 3-7.1 4.7-11.3 4.7H352c-8.8 0-16-7.2-16-16V102.6c0-4.2 1.7-8.3 4.7-11.3l63.9-63.9c8.1-8.1 5.2-21.8-6-24.2C388.7 1.1 378.5 0 368 0C288.5 0 224 64.5 224 144l0 .8 85.3 85.3c36-9.1 75.8 .5 104 28.7L429 274.5c49-23 83-72.8 83-130.5zM56 432a24 24 0 1 1 48 0 24 24 0 1 1 -48 0z", "0 0 512 512", "#0e2a47", "24px", "10px");
  var iRemaining = badge("M0 112.5V422.3c0 18 10.1 35 27 41.3c87 32.5 174 10.3 261-11.9c79.8-20.3 159.6-40.7 239.3-18.9c23 6.3 48.7-9.5 48.7-33.4V89.7c0-18-10.1-35-27-41.3C462 15.9 375 38.1 288 60.3C208.2 80.6 128.4 100.9 48.7 79.1C25.6 72.8 0 88.6 0 112.5zM288 352c-44.2 0-80-43-80-96s35.8-96 80-96s80 43 80 96s-35.8 96-80 96zM64 352c35.3 0 64 28.7 64 64H64V352zm64-208c0 35.3-28.7 64-64 64V144h64zM512 304v64H448c0-35.3 28.7-64 64-64zM448 96h64v64c-35.3 0-64-28.7-64-64z", "0 0 576 512", "#0e2a47", "24px", "10px");
  var iRemainingGrid = icon("M0 112.5V422.3c0 18 10.1 35 27 41.3c87 32.5 174 10.3 261-11.9c79.8-20.3 159.6-40.7 239.3-18.9c23 6.3 48.7-9.5 48.7-33.4V89.7c0-18-10.1-35-27-41.3C462 15.9 375 38.1 288 60.3C208.2 80.6 128.4 100.9 48.7 79.1C25.6 72.8 0 88.6 0 112.5zM288 352c-44.2 0-80-43-80-96s35.8-96 80-96s80 43 80 96s-35.8 96-80 96zM64 352c35.3 0 64 28.7 64 64H64V352zm64-208c0 35.3-28.7 64-64 64V144h64zM512 304v64H448c0-35.3 28.7-64 64-64zM448 96h64v64c-35.3 0-64-28.7-64-64z", "0 0 576 512", "#0e2a47", "20px");
  var iMoney     = badge("M0 112.5V422.3c0 18 10.1 35 27 41.3c87 32.5 174 10.3 261-11.9c79.8-20.3 159.6-40.7 239.3-18.9c23 6.3 48.7-9.5 48.7-33.4V89.7c0-18-10.1-35-27-41.3C462 15.9 375 38.1 288 60.3C208.2 80.6 128.4 100.9 48.7 79.1C25.6 72.8 0 88.6 0 112.5zM288 352c-44.2 0-80-43-80-96s35.8-96 80-96s80 43 80 96s-35.8 96-80 96zM64 352c35.3 0 64 28.7 64 64H64V352zm64-208c0 35.3-28.7 64-64 64V144h64zM512 304v64H448c0-35.3 28.7-64 64-64zM448 96h64v64c-35.3 0-64-28.7-64-64z", "0 0 576 512", "#28a745", "24px", "10px");
  var iScale     = badge("M384 32H512c17.7 0 32 14.3 32 32s-14.3 32-32 32H398.4c-5.2 25.8-22.9 47.1-46.4 57.3V448H512c17.7 0 32 14.3 32 32s-14.3 32-32 32H320 128c-17.7 0-32-14.3-32-32s14.3-32 32-32H288V153.3c-23.5-10.3-41.2-31.6-46.4-57.3H128c-17.7 0-32-14.3-32-32s14.3-32 32-32H256c14.6-19.4 37.8-32 64-32s49.4 12.6 64 32zm55.6 288H584.4L512 195.8 439.6 320zM512 416c-62.9 0-115.2-34-126-78.9c-2.6-11 1-22.3 6.7-32.1l95.2-163.2c5-8.6 14.2-13.8 24.1-13.8s19.1 5.3 24.1 13.8l95.2 163.2c5.7 9.8 9.3 21.1 6.7 32.1C627.2 382 574.9 416 512 416zM126.8 195.8L54.4 320H199.3L126.8 195.8zM.9 337.1c-2.6-11 1-22.3 6.7-32.1l95.2-163.2c5-8.6 14.2-13.8 24.1-13.8s19.1 5.3 24.1 13.8l95.2 163.2c5.7 9.8 9.3 21.1 6.7 32.1C242 382 189.7 416 126.8 416S11.7 382 .9 337.1z", "0 0 640 512", "#28a745", "24px", "10px");
  var iScaleRed  = badge("M384 32H512c17.7 0 32 14.3 32 32s-14.3 32-32 32H398.4c-5.2 25.8-22.9 47.1-46.4 57.3V448H512c17.7 0 32 14.3 32 32s-14.3 32-32 32H320 128c-17.7 0-32-14.3-32-32s14.3-32 32-32H288V153.3c-23.5-10.3-41.2-31.6-46.4-57.3H128c-17.7 0-32-14.3-32-32s14.3-32 32-32H256c14.6-19.4 37.8-32 64-32s49.4 12.6 64 32zm55.6 288H584.4L512 195.8 439.6 320zM512 416c-62.9 0-115.2-34-126-78.9c-2.6-11 1-22.3 6.7-32.1l95.2-163.2c5-8.6 14.2-13.8 24.1-13.8s19.1 5.3 24.1 13.8l95.2 163.2c5.7 9.8 9.3 21.1 6.7 32.1C627.2 382 574.9 416 512 416zM126.8 195.8L54.4 320H199.3L126.8 195.8zM.9 337.1c-2.6-11 1-22.3 6.7-32.1l95.2-163.2c5-8.6 14.2-13.8 24.1-13.8s19.1 5.3 24.1 13.8l95.2 163.2c5.7 9.8 9.3 21.1 6.7 32.1C242 382 189.7 416 126.8 416S11.7 382 .9 337.1z", "0 0 640 512", "#c82333", "24px", "10px");
  var iCalDet    = icon("M96 32V64H48C21.5 64 0 85.5 0 112v48H448V112c0-26.5-21.5-48-48-48H352V32c0-17.7-14.3-32-32-32s-32 14.3-32 32V64H160V32c0-17.7-14.3-32-32-32S96 14.3 96 32zM448 192H0V464c0 26.5 21.5 48 48 48H400c26.5 0 48-21.5 48-48V192z", "0 0 448 512", "#666666", "18px");
  var iCalW      = icon("M128 0c17.7 0 32 14.3 32 32V64H288V32c0-17.7 14.3-32 32-32s32 14.3 32 32V64h48c26.5 0 48 21.5 48 48v48H0V112C0 85.5 21.5 64 48 64H96V32c0-17.7 14.3-32 32-32zM0 192H448V464c0 26.5-21.5 48-48 48H48c-26.5 0-48-21.5-48-48V192zm80 64c-8.8 0-16 7.2-16 16v64c0 8.8 7.2 16 16 16H368c8.8 0 16-7.2 16-16V272c0-8.8-7.2-16-16-16H80z", "0 0 448 512", "#666666", "18px");
  var iCard      = icon("M64 32C28.7 32 0 60.7 0 96v32H576V96c0-35.3-28.7-64-64-64H64zM576 224H0V416c0 35.3 28.7 64 64 64H512c35.3 0 64-28.7 64-64V224zM112 352h64c8.8 0 16 7.2 16 16s-7.2 16-16 16H112c-8.8 0-16-7.2-16-16s7.2-16 16-16zm112 16c0-8.8 7.2-16 16-16H368c8.8 0 16 7.2 16 16s-7.2 16-16 16H240c-8.8 0-16-7.2-16-16z", "0 0 576 512", "#666666", "18px");
  var iClip      = icon("M192 0c-41.8 0-77.4 26.7-90.5 64H64C28.7 64 0 92.7 0 128V448c0 35.3 28.7 64 64 64H320c35.3 0 64-28.7 64-64V128c0-35.3-28.7-64-64-64H282.5C269.4 26.7 233.8 0 192 0zm0 64a32 32 0 1 1 0 64 32 32 0 1 1 0-64zM112 192H272c8.8 0 16 7.2 16 16s-7.2 16-16 16H112c-8.8 0-16-7.2-16-16s7.2-16 16-16z", "0 0 384 512", "#666666", "18px");
  var iCheck     = icon("M256 512A256 256 0 1 0 256 0a256 256 0 1 0 0 512zM369 209L241 337c-9.4 9.4-24.6 9.4-33.9 0l-64-64c-9.4-9.4-9.4-24.6 0-33.9s24.6-9.4 33.9 0l47 47L335 175c9.4-9.4 24.6-9.4 33.9 0s9.4 24.6 0 33.9z", "0 0 512 512", "#008374", "16px");
  var iCalGrid   = icon("M128 0c17.7 0 32 14.3 32 32V64H288V32c0-17.7 14.3-32 32-32s32 14.3 32 32V64h48c26.5 0 48 21.5 48 48v48H0V112C0 85.5 21.5 64 48 64H96V32c0-17.7 14.3-32 32-32zM0 192H448V464c0 26.5-21.5 48-48 48H48c-26.5 0-48-21.5-48-48V192zm64 80v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V272c0-8.8-7.2-16-16-16H80c-8.8 0-16 7.2-16 16zm128 0v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V272c0-8.8-7.2-16-16-16H208c-8.8 0-16 7.2-16 16zm144-16c-8.8 0-16 7.2-16 16v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V272c0-8.8-7.2-16-16-16H336zM64 400v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V400c0-8.8-7.2-16-16-16H80c-8.8 0-16 7.2-16 16zm144-16c-8.8 0-16 7.2-16 16v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V400c0-8.8-7.2-16-16-16H208zm112 16v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V400c0-8.8-7.2-16-16-16H336c-8.8 0-16 7.2-16 16z", "0 0 448 512", "#0e2a47", "20px");
  var iHouseGrid = icon("M575.8 255.5c0 18-15 32.1-32 32.1h-32l.7 160.2c0 2.7-.2 5.4-.5 8.1V472c0 22.1-17.9 40-40 40H456c-1.1 0-2.2 0-3.3-.1c-1.4 .1-2.8 .1-4.2 .1H416 392c-22.1 0-40-17.9-40-40V448 384c0-17.7-14.3-32-32-32H256c-17.7 0-32 14.3-32 32v64 24c0 22.1-17.9 40-40 40H160 128.1c-1.5 0-3-.1-4.5-.2c-1.2 .1-2.4 .2-3.6 .2H104c-22.1 0-40-17.9-40-40V360c0-.9 0-1.9 .1-2.8V287.6H32c-18 0-32-14-32-32.1c0-9 3-17 10-24L266.4 8c7-7 15-8 22-8s15 2 21 7L564.8 231.5c8 7 12 15 11 24z", "0 0 576 512", "#0e2a47", "20px");
  var iHouseDet  = icon("M575.8 255.5c0 18-15 32.1-32 32.1h-32l.7 160.2c0 2.7-.2 5.4-.5 8.1V472c0 22.1-17.9 40-40 40H456c-1.1 0-2.2 0-3.3-.1c-1.4 .1-2.8 .1-4.2 .1H416 392c-22.1 0-40-17.9-40-40V448 384c0-17.7-14.3-32-32-32H256c-17.7 0-32 14.3-32 32v64 24c0 22.1-17.9 40-40 40H160 128.1c-1.5 0-3-.1-4.5-.2c-1.2 .1-2.4 .2-3.6 .2H104c-22.1 0-40-17.9-40-40V360c0-.9 0-1.9 .1-2.8V287.6H32c-18 0-32-14-32-32.1c0-9 3-17 10-24L266.4 8c7-7 15-8 22-8s15 2 21 7L564.8 231.5c8 7 12 15 11 24z", "0 0 576 512", "#666666", "18px");
  var iWrenchGrid= icon("M78.6 5C69.1-2.4 55.6-1.5 47 7L7 47c-8.5 8.5-9.4 22-2.1 31.6l80 104c4.5 5.9 11.6 9.4 19 9.4h54.1l109 109c-14.7 29-10 65.4 14.3 89.6l112 112c12.5 12.5 32.8 12.5 45.3 0l64-64c12.5-12.5 12.5-32.8 0-45.3l-112-112c-24.2-24.2-60.6-29-89.6-14.3l-109-109V104c0-7.5-3.5-14.5-9.4-19L78.6 5zM19.9 396.1C7.2 408.8 0 426.1 0 444.1C0 481.6 30.4 512 67.9 512c18 0 35.3-7.2 48-19.9L233.7 374.3c-7.8-20.9-9-43.6-3.6-65.1l-61.7-61.7L19.9 396.1zM512 144c0-10.5-1.1-20.7-3.2-30.5c-2.4-11.2-16.1-14.1-24.2-6l-63.9 63.9c-3 3-7.1 4.7-11.3 4.7H352c-8.8 0-16-7.2-16-16V102.6c0-4.2 1.7-8.3 4.7-11.3l63.9-63.9c8.1-8.1 5.2-21.8-6-24.2C388.7 1.1 378.5 0 368 0C288.5 0 224 64.5 224 144l0 .8 85.3 85.3c36-9.1 75.8 .5 104 28.7L429 274.5c49-23 83-72.8 83-130.5zM56 432a24 24 0 1 1 48 0 24 24 0 1 1 -48 0z", "0 0 512 512", "#0e2a47", "20px");
  var iHistory   = icon("M75 75L41 41C25.9 25.9 0 36.6 0 57.9V168c0 13.3 10.7 24 24 24H134.1c21.4 0 32.1-25.9 17-41l-30.8-30.8C155 85.5 203 64 256 64c106 0 192 86 192 192s-86 192-192 192c-40.8 0-78.6-12.7-109.7-34.4c-14.5-10.1-34.4-6.6-44.6 7.9s-6.6 34.4 7.9 44.6C151.2 495 201.7 512 256 512c141.4 0 256-114.6 256-256S397.4 0 256 0C185.3 0 121.3 28.7 75 75zm181 53c-13.3 0-24 10.7-24 24V256c0 6.4 2.5 12.5 7 17l72 72c9.4 9.4 24.6 9.4 33.9 0s9.4-24.6 0-33.9l-65-65V152c0-13.3-10.7-24-24-24z", "0 0 512 512", "#0e2a47", "20px");
  var iWallet    = icon("M64 32C28.7 32 0 60.7 0 96V416c0 35.3 28.7 64 64 64H448c35.3 0 64-28.7 64-64V192c0-35.3-28.7-64-64-64H80c-8.8 0-16-7.2-16-16s7.2-16 16-16H448c17.7 0 32-14.3 32-32s-14.3-32-32-32H64zM416 272a32 32 0 1 1 0 64 32 32 0 1 1 0-64z", "0 0 512 512", "#0e2a47", "20px");
  var iInfo      = icon("M256 512A256 256 0 1 0 256 0a256 256 0 1 0 0 512zM216 336h24V272H216c-13.3 0-24-10.7-24-24s10.7-24 24-24h48c13.3 0 24 10.7 24 24v88h8c13.3 0 24 10.7 24 24s-10.7 24-24 24H216c-13.3 0-24-10.7-24-24s10.7-24 24-24zm40-208a32 32 0 1 1 0 64 32 32 0 1 1 0-64z", "0 0 512 512", "#0e2a47", "14px");
  var iHeadset   = icon("M256 48C141.1 48 48 141.1 48 256v40c0 13.3-10.7 24-24 24s-24-10.7-24-24V256C0 114.6 114.6 0 256 0S512 114.6 512 256V400.1c0 48.6-39.4 88-88.1 88L313.6 488c-8.3 14.3-23.8 24-41.6 24H240c-26.5 0-48-21.5-48-48s21.5-48 48-48h32c17.8 0 33.3 9.7 41.6 24l110.4 .1c22.1 0 40-17.9 40-40V256c0-114.9-93.1-208-208-208zM144 208h16c17.7 0 32 14.3 32 32V352c0 17.7-14.3 32-32 32H144c-35.3 0-64-28.7-64-64V272c0-35.3 28.7-64 64-64zm224 0c35.3 0 64 28.7 64 64v48c0 35.3-28.7 64-64 64H352c-17.7 0-32-14.3-32-32V240c0-17.7 14.3-32 32-32h16z", "0 0 512 512", "#008374", "13px");
  var iPhone     = icon("M164.9 24.6c-7.7-18.6-28-28.5-47.4-23.2l-88 24C12.1 30.2 0 46 0 64C0 311.4 200.6 512 448 512c18 0 33.8-12.1 38.6-29.5l24-88c5.3-19.4-4.6-39.7-23.2-47.4l-96-40c-16.3-6.8-35.2-2.1-46.3 11.6L304.7 368C234.3 334.7 177.3 277.7 144 207.3L193.3 167c13.7-11.2 18.4-30 11.6-46.3l-40-96z", "0 0 512 512", "#0e2a47", "12px");
  var iEmail     = icon("M48 64C21.5 64 0 85.5 0 112c0 15.1 7.1 29.3 19.2 38.4L236.8 313.6c11.4 8.5 27 8.5 38.4 0L492.8 150.4c12.1-9.1 19.2-23.3 19.2-38.4c0-26.5-21.5-48-48-48H48zM0 176V384c0 35.3 28.7 64 64 64H448c35.3 0 64-28.7 64-64V176L294.4 339.2c-22.8 17.1-54 17.1-76.8 0L0 176z", "0 0 512 512", "#0e2a47", "12px");
  var iCalGray   = '<div style="background:transparent;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0;border:1px solid #e0e0e0;">' + icon("M128 0c17.7 0 32 14.3 32 32V64H288V32c0-17.7 14.3-32 32-32s32 14.3 32 32V64h48c26.5 0 48 21.5 48 48v48H0V112C0 85.5 21.5 64 48 64H96V32c0-17.7 14.3-32 32-32zM0 192H448V464c0 26.5-21.5 48-48 48H48c-26.5 0-48-21.5-48-48V192zm64 80v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V272c0-8.8-7.2-16-16-16H80c-8.8 0-16 7.2-16 16zm128 0v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V272c0-8.8-7.2-16-16-16H208c-8.8 0-16 7.2-16 16zm144-16c-8.8 0-16 7.2-16 16v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V272c0-8.8-7.2-16-16-16H336zM64 400v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V400c0-8.8-7.2-16-16-16H80c-8.8 0-16 7.2-16 16zm144-16c-8.8 0-16 7.2-16 16v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V400c0-8.8-7.2-16-16-16H208zm112 16v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V400c0-8.8-7.2-16-16-16H336c-8.8 0-16 7.2-16 16z", "0 0 448 512", "#666666", "14px") + '</div>';

  var page =
    '<div class="receipt-container">' +

    '<div class="sender-block">' +
    '<img class="sender-logo-icon" src="' + logoSrc + '">' +
    '<div class="sender-text-content"><strong>Gallarzo LLC</strong><br>2989 Pacific Vista<br>Chino Hills, CA 91709</div>' +
    '</div>' +

    '<div class="recipient-block">' +
    '<strong style="' + tenantNameStyle + '">' + escHtml(d.tenantName) + '</strong>' +
    escHtml(maddr1) + '<br>' + escHtml(maddr2) +
    '</div>' +

    '<div class="header-right-meta">' +
    '<div class="logo-area">' +
    '<img src="' + logoSrc + '" style="width:72px;height:72px;object-fit:contain;">' +
    '<div class="logo-text" style="display:flex;align-items:baseline;gap:8px;"><h1>GALLARZO</h1><h1 style="letter-spacing:1px;">LLC</h1></div>' +
    '</div>' +
    '<div class="receipt-title">RENTAL <span>RECEIPT</span></div>' +
    '</div>' +

    '<div class="content-wrapper">' +
    '<div class="content-columns">' +

    '<div class="column col-left">' +
    '<div class="section-header">' + iDollar + '<h3>ACCOUNT SUMMARY</h3></div>' +
    '<div class="' + rentSummaryClass + '"><div class="row-label">' + iHouse + '<div class="rent-line-text"><span>Rent Amount</span><small class="rent-address-line">' + rentAddressHtml + '</small></div></div><div class="row-value rent-row-value">' + fmtMoney(d.rentDue) + '</div></div>' +
    '<div class="summary-row"><div class="row-label">' + iClock + '<div><span>Late Fee</span><small>' + (d.isWaived ? 'Waived' : '(If applicable)') + '</small></div></div><div class="row-value' + (d.lateFeeRaw > 0 && !d.isWaived ? ' text-red' : d.isWaived ? ' text-green' : '') + '">' + (d.isWaived ? fmtMoney(d.lateFeeRaw) + ' <span style="font-size:10px;font-weight:600;color:var(--green);">(Waived)</span>' : fmtMoney(d.lateFee)) + '</div></div>' +
    '<div class="summary-row"><div class="row-label">' + iWrench + '<div><span>Other Charges</span><small>(If applicable)</small></div></div><div class="row-value">' + fmtMoney(d.extra) + '</div></div>' +
    '<div class="summary-row"><div class="row-label">' + iRemaining + '<div><span>Remaining Balance</span><small>(Previous unpaid)</small></div></div><div class="row-value' + (d.priorBalance > 0 ? ' text-red' : '') + '">' + fmtMoney(d.priorBalance > 0 ? d.priorBalance : 0) + '</div></div>' +
    '<div class="totals-section">' +
    '<div class="total-row"><span>TOTAL AMOUNT DUE</span><span>' + fmtMoney(d.totalDue) + '</span></div>' +
    '<div class="total-row amount-paid-box"><div class="row-label">' + iMoney + '<span class="text-green">AMOUNT PAID</span></div><span class="text-green">-' + fmtMoney(d.amountPaid) + '</span></div>' +
    '<div class="total-row ' + balanceBox + '"><div class="row-label">' + (hasBalance ? iScaleRed : iScale) + '<span class="' + balanceClass + '">' + balanceLabel + '</span></div><span class="' + balanceClass + '">' + balanceDisplay + '</span></div>' +
    '</div></div>' +

    '<div class="column col-right">' +
    '<div class="section-header">' + iCalGray + '<h3 style="color:var(--text-dark);">PAYMENT DETAILS</h3></div>' +
    '<div class="detail-item">' + iCalDet + '<div class="detail-text"><label>Date Paid</label><p>' + escHtml(d.paymentDate) + '</p></div></div>' +
    '<div class="detail-item">' + iCalW + '<div class="detail-text"><label>Lease Period</label><p>' + escHtml(leasePeriod) + '</p></div></div>' +
    '<div class="detail-item">' + iCard + '<div class="detail-text"><label>Payment Method</label><p>' + escHtml(d.paymentMethod) + '</p></div></div>' +
    (rentChange !== 0 ?
      '<div class="detail-item">' + iHouseDet + '<div class="detail-text"><label>' + (rentChange > 0 ? 'Rent Increase' : 'Rent Change') + ' Effective ' + escHtml(d.rentEffective) + '</label>' +
      '<p>' + fmtMoney(d.rentDue) + ' &rarr; ' + fmtMoney(d.nextRent) + '</p>' +
      '<label style="margin:3px 0 0;">' + (rentChange > 0 ? '+' : '') + fmtMoney(rentChange) + ' per month</label></div></div>' : '') +
    '<div class="detail-item">' + iClip + '<div class="detail-text"><label>Notes</label><p style="font-weight:400;color:var(--text-gray);font-size:12px;margin-top:4px;">' + escHtml(notes) + '</p></div></div>' +
    '</div>' +
    '</div>' +

    '<div class="receipt-confirmation">' + iCheck + '<span>Thank you! Your payment has been received.</span></div>' +

    '<div class="next-month-title">NEXT MONTH PAYMENT</div>' +
    '<div class="next-month-box"><div class="next-month-grid">' +
    '<div class="grid-item">' + iCalGrid + '<h4>Due Date</h4><p>' + escHtml(d.nextDueDate) + '</p></div>' +
    '<div class="grid-item">' + iHouseGrid + '<h4>' + (rentChange !== 0 ? 'New Rent Amount' : 'Rent Amount') + '</h4><p>' + fmtMoney(d.nextRent) + '</p></div>' +
    '<div class="grid-item">' + iWrenchGrid + '<h4>Extra Charges</h4><p>' + fmtMoney(d.nextExtra) + '</p></div>' +
    '<div class="grid-item">' + iRemainingGrid + '<h4>' + nextBalanceLabel + '</h4><p class="' + nextBalanceClass + '">' + nextBalanceDisplay + '</p></div>' +
    '<div class="grid-item total-due">' + iWallet + '<h4>TOTAL DUE</h4><p>' + fmtMoney(nextTotalDisplay) + '</p></div>' +
    '</div>' +
    '<div class="late-fee-alert">' + iInfo + '<span>Payments received after ' + escHtml(d.lateDueDate) + ' will incur a late fee of ' + fmtMoney(d.nextLateFee) + '.</span></div>' +
    '</div>' +

    '<div class="footer">' +
    '<div class="footer-line" style="align-items:flex-start;"><div class="footer-support-icon" style="margin-top:1px;">' + iHeadset + '</div><span>We appreciate your on-time payment. If you have any questions, please contact us.</span></div>' +
    '<div class="footer-line footer-links"><span class="footer-link">' + iPhone + ' (951) 453-1632</span><span class="footer-link">' + iEmail + ' gallarzollc@gmail.com</span></div>' +
    '</div>' +
    '</div>' +
    '</div>';

  if (pageOnly) return page;
  return '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">' + getReceiptCss() + '</head><body>' + page + '</body></html>';
}

// =============================================================
//  BUILD VACANT PAGE HTML — same layout as the receipt
// =============================================================
function buildVacantHtml(d) {
  var lc    = d.propertyAddress.lastIndexOf(",");
  var addr1 = streetPart(d.propertyAddress);
  var addr2 = lc !== -1 ? d.propertyAddress.substring(lc + 1).trim() : "";
  var period  = d.rentalMonth + " 1, " + d.rentalYear + " - " + d.rentalMonth + " " + lastDayOfMonth(d.rentalMonth, d.rentalYear) + ", " + d.rentalYear;
  var logoSrc = "data:image/png;base64," + getLogoBase64();
  var lastTenant = d.lastTenant ? d.lastTenant : "None in " + d.rentalYear;
  var lastRent   = d.lastRent > 0 ? fmtMoney(d.lastRent) : "-";

  var ICONS = {
    dollar: ["M160 0c17.7 0 32 14.3 32 32V67.7c1.6 .2 3.1 .4 4.7 .7c.4 .1 .7 .1 1.1 .2l48 8.8c17.4 3.2 28.9 19.9 25.7 37.2s-19.9 28.9-37.2 25.7l-47.5-8.7c-31.3-4.6-58.9-1.5-78.3 6.2s-27.2 18.3-29 28.1c-2 10.7-.5 16.7 1.2 20.4c1.8 3.9 5.5 8.3 12.8 13.2c16.3 10.7 41.3 17.7 73.7 26.3l2.9 .8c28.6 7.6 63.6 16.8 89.6 33.8c14.2 9.3 27.6 21.9 35.9 39.5c8.5 17.9 10.3 37.9 6.4 59.2c-6.9 38-33.1 63.4-65.6 76.7c-13.7 5.6-28.6 9.2-44.4 11V480c0 17.7-14.3 32-32 32s-32-14.3-32-32V445.1c-.4-.1-.9-.1-1.3-.2l-.2 0 0 0c-24.4-3.8-64.5-14.3-91.5-26.3c-16.1-7.2-23.4-26.1-16.2-42.2s26.1-23.4 42.2-16.2c20.9 9.3 55.3 18.5 75.2 21.6c31.9 4.7 58.2 2 76-5.3c16.9-6.9 24.6-16.9 26.8-28.9c1.9-10.6 .4-16.7-1.3-20.4c-1.9-4-5.6-8.4-13-13.3c-16.4-10.7-41.5-17.7-74-26.3l-2.8-.7 0 0C119.4 279.3 84.4 270 58.4 253c-14.2-9.3-27.5-22-35.8-39.6c-8.4-17.9-10.1-37.9-6.1-59.2C23.7 116 52.3 91.2 84.8 78.3c13.3-5.3 27.9-8.9 43.2-11V32c0-17.7 14.3-32 32-32z", "0 0 320 512"],
    clip: ["M192 0c-41.8 0-77.4 26.7-90.5 64H64C28.7 64 0 92.7 0 128V448c0 35.3 28.7 64 64 64H320c35.3 0 64-28.7 64-64V128c0-35.3-28.7-64-64-64H282.5C269.4 26.7 233.8 0 192 0zm0 64a32 32 0 1 1 0 64 32 32 0 1 1 0-64zM112 192H272c8.8 0 16 7.2 16 16s-7.2 16-16 16H112c-8.8 0-16-7.2-16-16s7.2-16 16-16z", "0 0 384 512"],
    cal: ["M128 0c17.7 0 32 14.3 32 32V64H288V32c0-17.7 14.3-32 32-32s32 14.3 32 32V64h48c26.5 0 48 21.5 48 48v48H0V112C0 85.5 21.5 64 48 64H96V32c0-17.7 14.3-32 32-32zM0 192H448V464c0 26.5-21.5 48-48 48H48c-26.5 0-48-21.5-48-48V192zm64 80v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V272c0-8.8-7.2-16-16-16H80c-8.8 0-16 7.2-16 16zm128 0v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V272c0-8.8-7.2-16-16-16H208c-8.8 0-16 7.2-16 16zm144-16c-8.8 0-16 7.2-16 16v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V272c0-8.8-7.2-16-16-16H336zM64 400v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V400c0-8.8-7.2-16-16-16H80c-8.8 0-16 7.2-16 16zm144-16c-8.8 0-16 7.2-16 16v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V400c0-8.8-7.2-16-16-16H208zm112 16v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V400c0-8.8-7.2-16-16-16H336c-8.8 0-16 7.2-16 16z", "0 0 448 512"],
    calw: ["M128 0c17.7 0 32 14.3 32 32V64H288V32c0-17.7 14.3-32 32-32s32 14.3 32 32V64h48c26.5 0 48 21.5 48 48v48H0V112C0 85.5 21.5 64 48 64H96V32c0-17.7 14.3-32 32-32zM0 192H448V464c0 26.5-21.5 48-48 48H48c-26.5 0-48-21.5-48-48V192zm80 64c-8.8 0-16 7.2-16 16v64c0 8.8 7.2 16 16 16H368c8.8 0 16-7.2 16-16V272c0-8.8-7.2-16-16-16H80z", "0 0 448 512"],
    info: ["M256 512A256 256 0 1 0 256 0a256 256 0 1 0 0 512zM216 336h24V272H216c-13.3 0-24-10.7-24-24s10.7-24 24-24h48c13.3 0 24 10.7 24 24v88h8c13.3 0 24 10.7 24 24s-10.7 24-24 24H216c-13.3 0-24-10.7-24-24s10.7-24 24-24zm40-208a32 32 0 1 1 0 64 32 32 0 1 1 0-64z", "0 0 512 512"],
    phone: ["M164.9 24.6c-7.7-18.6-28-28.5-47.4-23.2l-88 24C12.1 30.2 0 46 0 64C0 311.4 200.6 512 448 512c18 0 33.8-12.1 38.6-29.5l24-88c5.3-19.4-4.6-39.7-23.2-47.4l-96-40c-16.3-6.8-35.2-2.1-46.3 11.6L304.7 368C234.3 334.7 177.3 277.7 144 207.3L193.3 167c13.7-11.2 18.4-30 11.6-46.3l-40-96z", "0 0 512 512"],
    mail: ["M48 64C21.5 64 0 85.5 0 112c0 15.1 7.1 29.3 19.2 38.4L236.8 313.6c11.4 8.5 27 8.5 38.4 0L492.8 150.4c12.1-9.1 19.2-23.3 19.2-38.4c0-26.5-21.5-48-48-48H48zM0 176V384c0 35.3 28.7 64 64 64H448c35.3 0 64-28.7 64-64V176L294.4 339.2c-22.8 17.1-54 17.1-76.8 0L0 176z", "0 0 512 512"],
    hist: ["M75 75L41 41C25.9 25.9 0 36.6 0 57.9V168c0 13.3 10.7 24 24 24H134.1c21.4 0 32.1-25.9 17-41l-30.8-30.8C155 85.5 203 64 256 64c106 0 192 86 192 192s-86 192-192 192c-40.8 0-78.6-12.7-109.7-34.4c-14.5-10.1-34.4-6.6-44.6 7.9s-6.6 34.4 7.9 44.6C151.2 495 201.7 512 256 512c141.4 0 256-114.6 256-256S397.4 0 256 0C185.3 0 121.3 28.7 75 75zm181 53c-13.3 0-24 10.7-24 24V256c0 6.4 2.5 12.5 7 17l72 72c9.4 9.4 24.6 9.4 33.9 0s9.4-24.6 0-33.9l-65-65V152c0-13.3-10.7-24-24-24z", "0 0 512 512"],
    house: ["M575.8 255.5c0 18-15 32.1-32 32.1h-32l.7 160.2c0 2.7-.2 5.4-.5 8.1V472c0 22.1-17.9 40-40 40H456c-1.1 0-2.2 0-3.3-.1c-1.4 .1-2.8 .1-4.2 .1H416 392c-22.1 0-40-17.9-40-40V448 384c0-17.7-14.3-32-32-32H256c-17.7 0-32 14.3-32 32v64 24c0 22.1-17.9 40-40 40H160 128.1c-1.5 0-3-.1-4.5-.2c-1.2 .1-2.4 .2-3.6 .2H104c-22.1 0-40-17.9-40-40V360c0-.9 0-1.9 .1-2.8V287.6H32c-18 0-32-14-32-32.1c0-9 3-17 10-24L266.4 8c7-7 15-8 22-8s15 2 21 7L564.8 231.5c8 7 12 15 11 24z", "0 0 576 512"],
    user: ["M224 256A128 128 0 1 0 224 0a128 128 0 1 0 0 256zm-45.7 48C79.8 304 0 383.8 0 482.3C0 498.7 13.3 512 29.7 512H418.3c16.4 0 29.7-13.3 29.7-29.7C448 383.8 368.2 304 269.7 304H178.3z", "0 0 448 512"]
  };
  function icon(name, color, sz) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + ICONS[name][1] + '" width="' + sz + '" height="' + sz + '" fill="' + color + '" style="flex-shrink:0;"><path d="' + ICONS[name][0] + '"/></svg>';
  }
  function badge(name, bg, sz, iSz) {
    return '<div style="background:' + bg + ';width:' + sz + ';height:' + sz + ';border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0;">' + icon(name, "white", iSz) + '</div>';
  }
  function detail(name, label, value, small) {
    return '<div class="detail-item">' + icon(name, "#666666", "18px") + '<div class="detail-text"><label>' + label + '</label><p>' + escHtml(value) + '</p>' +
           (small ? '<label style="margin:3px 0 0;">' + escHtml(small) + '</label>' : '') + '</div></div>';
  }
  function cell(name, label, value) {
    return '<div class="grid-item">' + icon(name, "#0e2a47", "20px") + '<h4>' + label + '</h4><p>' + escHtml(value) + '</p></div>';
  }

  var page =
    '<div class="receipt-container">' +

    '<div class="sender-block">' +
    '<img class="sender-logo-icon" src="' + logoSrc + '">' +
    '<div class="sender-text-content"><strong>Gallarzo LLC</strong><br>2989 Pacific Vista<br>Chino Hills, CA 91709</div>' +
    '</div>' +

    '<div class="recipient-block">' +
    '<strong>Vacant Unit</strong>' +
    escHtml(addr1) + '<br>' + escHtml(addr2) +
    '</div>' +

    '<div class="header-right-meta">' +
    '<div class="logo-area">' +
    '<img src="' + logoSrc + '" style="width:72px;height:72px;object-fit:contain;">' +
    '<div class="logo-text" style="display:flex;align-items:baseline;gap:8px;"><h1>GALLARZO</h1><h1 style="letter-spacing:1px;">LLC</h1></div>' +
    '</div>' +
    '<div class="receipt-title">PROPERTY <span>VACANT</span></div>' +
    '</div>' +

    '<div class="content-wrapper">' +
    '<div class="content-columns">' +

    '<div class="column col-left">' +
    '<div class="section-header">' + badge("dollar", "#008374", "28px", "14px") + '<h3>ACCOUNT SUMMARY</h3></div>' +
    '<div style="background:#0e2a47;border-radius:8px;padding:30px 16px;margin:4px 0 14px;text-align:center;color:#ffffff;">' +
      icon("house", "#ffffff", "44px") +
      '<div style="font-size:23px;font-weight:700;letter-spacing:1px;margin-top:10px;">PROPERTY VACANT</div>' +
      '<div style="font-size:13px;margin-top:6px;color:#d5e3ee;">' + escHtml(d.rentalMonth) + ' ' + d.rentalYear + '</div>' +
    '</div>' +
    '<div class="summary-row"><div class="row-label"><span>Rent Due</span></div><div class="row-value">$0.00</div></div>' +
    '<div class="summary-row"><div class="row-label"><span>Payment Received</span></div><div class="row-value">$0.00</div></div>' +
    '<div class="total-row balance-ok-box" style="margin-top:8px;"><span>BALANCE DUE</span><span>$0.00</span></div>' +
    '</div>' +

    '<div class="column col-right">' +
    '<div class="section-header">' + badge("cal", "#0e2a47", "26px", "12px") + '<h3 style="color:var(--text-dark);">VACANCY DETAILS</h3></div>' +
    detail("house", "Unit", addr1, addr2) +
    detail("calw", "Vacant Period", period) +
    detail("user", "Last Tenant", lastTenant, d.lastTenantMonth ? "Through " + d.lastTenantMonth + " " + d.rentalYear : "") +
    '<div class="detail-item">' + icon("clip", "#666666", "18px") + '<div class="detail-text"><label>Notes</label><p style="font-weight:400;color:var(--text-gray);font-size:12px;margin-top:4px;">No tenant on the rent roll this month. No rent was charged or received.</p></div></div>' +
    '</div>' +
    '</div>' +

    '<div class="next-month-title" style="margin-top:8px;">VACANCY SUMMARY</div>' +
    '<div class="next-month-box"><div class="next-month-grid">' +
    cell("house", "Status", "Vacant") +
    cell("cal", "First Vacant Month", d.firstVacantMonth + " " + d.rentalYear) +
    cell("hist", "Months Vacant", String(d.monthsVacant)) +
    cell("dollar", "Last Monthly Rent", lastRent) +
    '</div>' +
    '<div class="late-fee-alert">' + icon("info", "#0e2a47", "14px") + '<span>Internal record. This is not a payment receipt.</span></div>' +
    '</div>' +

    '<div class="footer">' +
    '<div class="footer-line footer-links"><span class="footer-link">' + icon("phone", "#0e2a47", "12px") + ' (951) 453-1632</span><span class="footer-link">' + icon("mail", "#0e2a47", "12px") + ' gallarzollc@gmail.com</span></div>' +
    '</div>' +
    '</div>' +
    '</div>';

  return '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">' + getReceiptCss() + '</head><body>' + page + '</body></html>';
}

// =============================================================
//  SIDEBAR HTML
// =============================================================
function buildSidebarHtml() {
  var html = '<!DOCTYPE html><html><head><meta charset="UTF-8">';
  html += '<style>';
  html += 'body{font-family:Arial,sans-serif;font-size:13px;padding:16px;color:#333;}';
  html += 'h2{color:#0e2a47;margin-bottom:16px;font-size:16px;}';
  html += 'label{display:block;font-weight:bold;margin-bottom:4px;color:#0e2a47;}';
  html += 'select{width:100%;padding:7px;border:1px solid #ccc;border-radius:4px;font-size:13px;margin-bottom:14px;}';
  html += 'button{width:100%;padding:10px;background:#008374;color:white;border:none;border-radius:4px;font-size:14px;font-weight:bold;cursor:pointer;margin-bottom:10px;}';
  html += 'button:hover{background:#006b5e;}button:disabled{background:#aaa;cursor:not-allowed;}';
  html += '.status{padding:10px;border-radius:4px;font-size:12px;display:none;margin-top:8px;white-space:pre-wrap;}';
  html += '.ok{background:#eef7f6;color:#005f52;border:1px solid #008374;}';
  html += '.err{background:#fdecea;color:#a00;border:1px solid #c82333;}';
  html += '.warn{background:#fff8e1;color:#7a5800;border:1px solid #f0c000;}';
  html += '.spinner{display:none;text-align:center;padding:10px;color:#666;}';
  html += '</style></head><body>';
  html += '<h2>&#127968; Generate Receipts</h2>';
  html += '<label for="monthSel">Rental Month</label>';
  html += '<select id="monthSel"><option value="">Loading months...</option></select>';
  html += '<label for="tenantSel">Tenant</label>';
  html += '<select id="tenantSel"><option value="">Select a month first</option></select>';
  html += '<button id="genBtn" onclick="startGenerate()" disabled>Generate Receipts</button>';
  html += '<div class="spinner" id="spinner">Working...</div>';
  html += '<div class="status" id="status"></div>';
  html += '<script>';
  html += 'google.script.run';
  html += '  .withSuccessHandler(function(months){';
  html += '    var sel = document.getElementById("monthSel");';
  html += '    sel.innerHTML = "";';
  html += '    var o = document.createElement("option"); o.value = ""; o.text = "-- Select Month --"; sel.appendChild(o);';
  html += '    months.forEach(function(m){ var op = document.createElement("option"); op.value = m; op.text = m; sel.appendChild(op); });';
  html += '  })';
  html += '  .withFailureHandler(function(e){';
  html += '    var sel = document.getElementById("monthSel"); sel.innerHTML = "";';
  html += '    var o = document.createElement("option"); o.text = "Error: " + e.message; sel.appendChild(o);';
  html += '  })';
  html += '  .getAvailableMonths();';
  html += 'document.getElementById("monthSel").addEventListener("change", function(){';
  html += '  var month = this.value, tSel = document.getElementById("tenantSel"), btn = document.getElementById("genBtn");';
  html += '  btn.disabled = true; tSel.innerHTML = "";';
  html += '  if (!month) { var o = document.createElement("option"); o.text = "Select a month first"; tSel.appendChild(o); return; }';
  html += '  var lo = document.createElement("option"); lo.text = "Loading..."; tSel.appendChild(lo);';
  html += '  google.script.run';
  html += '    .withSuccessHandler(function(tenants){';
  html += '      tSel.innerHTML = "";';
  html += '      var a = document.createElement("option"); a.value = "all"; a.text = "-- All tenants --"; tSel.appendChild(a);';
  html += '      tenants.forEach(function(t){ var op = document.createElement("option"); op.value = t; op.text = t; tSel.appendChild(op); });';
  html += '      btn.disabled = false;';
  html += '    })';
  html += '    .withFailureHandler(function(e){ tSel.innerHTML = ""; var o = document.createElement("option"); o.text = "Error: " + e.message; tSel.appendChild(o); })';
  html += '    .getTenantsForMonth(month);';
  html += '});';
  html += 'function startGenerate() {';
  html += '  var month = document.getElementById("monthSel").value;';
  html += '  var tenant = document.getElementById("tenantSel").value;';
  html += '  if (!month) { alert("Please select a month."); return; }';
  html += '  var mode = (tenant === "all") ? "all" : "single";';
  html += '  document.getElementById("genBtn").disabled = true;';
  html += '  document.getElementById("spinner").style.display = "block";';
  html += '  document.getElementById("status").style.display = "none";';
  html += '  google.script.run';
  html += '    .withSuccessHandler(function(r){';
  html += '      if (!r.success) { setLoading(false); showStatus("Error: " + r.message, "err"); return; }';
  html += '      showStatus("Queue ready: " + r.total + " receipt(s).", "warn");';
  html += '      runBatch();';
  html += '    })';
  html += '    .withFailureHandler(function(e){ setLoading(false); showStatus("Error: " + e.message, "err"); })';
  html += '    .initQueue(mode, month, tenant);';
  html += '}';
  html += 'function runBatch() {';
  html += '  google.script.run';
  html += '    .withSuccessHandler(function(r){';
  html += '      showStatus(r.message, r.done && !r.hasWarnings ? "ok" : "warn");';
  html += '      if (!r.done) { setTimeout(runBatch, 1500); } else { setLoading(false); }';
  html += '    })';
  html += '    .withFailureHandler(function(e){ setLoading(false); showStatus("Error: " + e.message, "err"); })';
  html += '    .processBatch();';
  html += '}';
  html += 'function setLoading(on) {';
  html += '  document.getElementById("spinner").style.display = on ? "block" : "none";';
  html += '  document.getElementById("genBtn").disabled = on;';
  html += '}';
  html += 'function showStatus(msg, cls) {';
  html += '  var el = document.getElementById("status");';
  html += '  el.textContent = msg; el.className = "status " + cls; el.style.display = "block";';
  html += '}';
  html += '<\/script></body></html>';
  return html;
}


// =============================================================
//  DIAGNOSE
// =============================================================
function diagnose() {
  var msg = "DIAGNOSE\n";
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    msg += "Spreadsheet: " + ss.getName() + "\n";
    var months = getAvailableMonths();
    msg += "Months: " + months.join(", ") + "\n";
    for (var i = 0; i < months.length; i++) {
      var t = getTenantsForMonth(months[i]);
      msg += "  " + months[i] + " (" + t.length + "): " + t.join(", ") + "\n";
    }
    var rootId = extractId(DRIVE_ROOT_FOLDER_URL);
    msg += "Folder: " + DriveApp.getFolderById(rootId).getName();
  } catch(e) {
    msg += "ERROR: " + e.message;
  }
  Logger.log(msg);
  SpreadsheetApp.getUi().alert(msg);
}


// =============================================================
//  HELPERS
// =============================================================
function extractId(u) {
  if (!u) return "";
  var m = u.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (m) return m[1];
  m = u.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (m) return m[1];
  return u.trim();
}
function getOrCreateFolder(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}
function streetPart(address) {
  // "10361 Lehigh Ave, Apt C, Montclair CA 91763" -> "10361 Lehigh Ave, Apt C"
  var lc = address.lastIndexOf(",");
  return lc !== -1 ? address.substring(0, lc).trim() : address.trim();
}
function sanitizeName(s) {
  return s.replace(/[\/\\:*?"<>|]/g, "_").trim();
}
function toNum(val) {
  if (val === null || val === undefined || val === "") return 0;
  var n = parseFloat(String(val).replace(/[$,]/g, ""));
  return isNaN(n) ? 0 : n;
}
function roundMoney(n) {
  return Math.round((toNum(n) + Number.EPSILON) * 100) / 100;
}
function recipientNameStyle(name) {
  // Keep tenant names on one line, but keep the normal 10pt size used by the address block.
  // The wider recipient block prevents normal long names from wrapping.
  // Only extremely long names shrink slightly, then ellipsis is used as a safety fallback.
  var len = String(name || "").length;
  var fontSize = 10;
  if (len > 80) fontSize = 8.4;
  else if (len > 70) fontSize = 8.8;
  else if (len > 60) fontSize = 9.2;
  else if (len > 52) fontSize = 9.6;
  return "display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:" + fontSize + "pt;line-height:1.12;margin:0;padding:0;";
}
function fmtMoney(n) {
  if (!n || n === 0) return "$0.00";
  var s = n < 0 ? "-" : "";
  return s + "$" + Math.abs(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
function fmtDate(val) {
  if (!val) return "";
  var d = (val instanceof Date) ? val : new Date(val);
  if (isNaN(d)) return String(val);
  return String(d.getMonth()+1).padStart(2,"0") + "/" + String(d.getDate()).padStart(2,"0") + "/" + d.getFullYear();
}
function lastDayOfMonth(monthName, year) {
  var m = MONTH_ORDER[monthName];
  if (!m) return 30;
  return new Date(year, m, 0).getDate();
}
function escHtml(s) {
  return String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}
