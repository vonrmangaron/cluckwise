(function(){
  const DEFAULT_SETTINGS = { fontSize:'large', lang:'en' };
  const FONT_SIZE_MAP = { small:'13px', medium:'15px', large:'17px' };
  const TRANSLATIONS = {
    en: {
      today:'Today', thisWeek:'This Week', upcoming:'Upcoming',
      nothingToday:'Nothing scheduled today.', enjoyQuiet:'Enjoy the quiet one.',
      allDone:'All done for today!', hereWhatsOn:"Here's what's on today.",
      tasksComplete:'tasks complete', auditToday:'Audit today',
      noTasksToday:'No tasks scheduled for today.', noTasksWeek:'No tasks scheduled this week.',
      noTasksUpcoming:'No upcoming tasks scheduled.', noAudits:'No upcoming audits scheduled.',
      upcomingAudits:'Upcoming Audits', settings:'Settings', taskTextSize:'Task text size',
      small:'Small', medium:'Medium', large:'Large',
      settingsNote:'This only changes how it looks on this device. Colors and theme follow whatever the manager has set in the main app.',
      language:'Language', farmConnection:'Farm connection', connect:'Connect', refreshNow:'Refresh now',
      farmNamePlaceholder:'e.g. Riverside Farm', farmNameNote:'⚠️ Enter the exact farm name your farm owner gave you.',
      overdueTasks:'Overdue tasks', gotIt:'Got it', synced:'Synced', loadingTasks:"Loading today's tasks…",
      connectedFarm:'Connected — farm', enterFarmName:'Enter the farm name your farm owner gave you.',
      reportProblem:'Report Problem', photo:'Photo',
      whatsTheProblem:"What's the problem?", shedNumber:'Shed Number',
      whereInShed:'Where in the shed?', yourName:'Your Name', submitReport:'Submit Report',
      tapToPhoto:'Tap to take photo', retake:'Retake', submitHint:'Fill all fields to submit. Report will open WhatsApp so you can attach the photo.',
      reportSubmitted:'Report submitted', reportSavedOffline:'Report saved. Will sync when online.',
      connectFirst:'Connect to your farm first (Settings).', fillAllFields:'Please fill in all fields.',
      abToday:'Today', abTomorrow:'Tomorrow', abDays:'days', abPrepDone:'prep done',
      abAllDone:'All prep tasks done 🎉', abNoTasks:'No prep tasks scheduled yet.',
      abMore:'more — see This Week', abOverdue:'Overdue',
      markedDone:'Marked done', reopenedTask:'Reopened', undo:'Undo',
      justNow:'just now', agoMin:'{n}m ago', agoHour:'{n}h ago',
      saving:'Saving…', offline:'Offline', offlineWaiting:'Offline — {n} waiting to sync',
      notSavedRetry:'Not saved yet — retrying', connecting:'Connecting…', notConnected:'Not connected',
      savedOnPhone:'No signal — saved on this phone. It will sync when you are back online.',
      showingSaved:'No connection — showing the last saved data.',
      batch:'Batch', day:'Day',
      wxNow:'Now', wxHigh:'H', wxLow:'L', wx_clear:'Clear', wx_mostlyClear:'Mostly clear', wx_partlyCloudy:'Partly cloudy', wx_overcast:'Overcast', wx_fog:'Fog', wx_drizzle:'Drizzle', wx_rain:'Rain', wx_heavyRain:'Heavy rain', wx_freezingRain:'Freezing rain', wx_snow:'Snow', wx_showers:'Showers', wx_thunderstorm:'Thunderstorm', dcDone:'{d} of {n} done', dnDay:'Day', dnTomorrow:'Tomorrow', dnYesterday:'Yesterday', dnPrev:'Previous day', dnNext:'Next day', dnNoTasks:'no tasks', dnDone:'{d}/{n} done', dnNoTasksOn:'No tasks scheduled for {d}.', dnNextTasks:'Next tasks: {d} ({n}) →', hrTitleToday:'Today', hrHottest:'Hottest: <b>{t}</b> at <b>{h}</b>', hrCoolest:'Coolest: <b>{t}</b> at <b>{h}</b>', hrRain:'Rain from <b>{s}</b> until <b>{e}</b>', hrUpTo:'up to {p}%', hrAgain:'again from <b>{h}</b>', hrSmall:'Small chance of rain — {p}% around <b>{h}</b>', hrDry:'No rain expected', hrWindiest:'Windiest: <b>{w}</b> at <b>{h}</b>', hrLoading:'Loading hourly forecast…', hrError:'Could not load the hourly forecast — check your connection.', hrMidnight:'midnight', hrTap:'Tap for hourly forecast', wxHeat:'Heat', wxFrost:'Frost', wxStorm:'Storm', wxRainLikely:'Rain likely', wxWindy:'Windy', wxWaiting:'Weather: waiting for the manager to set the farm location.', wxOk:'Weather: {place}', wxErr:"Weather: couldn't load — check your connection."
    },
    es: {
      today:'Hoy', thisWeek:'Esta semana', upcoming:'Próximas',
      nothingToday:'No hay tareas para hoy.', enjoyQuiet:'Disfruta el día tranquilo.',
      allDone:'¡Todo listo por hoy!', hereWhatsOn:'Esto es lo de hoy.',
      tasksComplete:'tareas completadas', auditToday:'Auditoría hoy',
      noTasksToday:'No hay tareas programadas para hoy.', noTasksWeek:'No hay tareas esta semana.',
      noTasksUpcoming:'No hay tareas próximas.', noAudits:'No hay auditorías próximas.',
      upcomingAudits:'Próximas Auditorías', settings:'Ajustes', taskTextSize:'Tamaño del texto',
      small:'Pequeño', medium:'Mediano', large:'Grande',
      settingsNote:'Esto solo cambia cómo se ve en este dispositivo. Los colores siguen lo que el gerente configuró en la app principal.',
      language:'Idioma', farmConnection:'Conexión de granja', connect:'Conectar', refreshNow:'Actualizar ahora',
      farmNamePlaceholder:'ej. Granja Riverside', farmNameNote:'⚠️ Escribe el nombre exacto que te dio el dueño de la granja.',
      overdueTasks:'Tareas atrasadas', gotIt:'Entendido', synced:'Guardado', loadingTasks:'Cargando tareas de hoy…',
      connectedFarm:'Conectado — granja', enterFarmName:'Escribe el nombre que te dio el dueño de la granja.',
      reportProblem:'Reportar Problema', photo:'Foto',
      whatsTheProblem:'¿Cuál es el problema?', shedNumber:'Número de Galpón',
      whereInShed:'¿Dónde en el galpón?', yourName:'Tu Nombre', submitReport:'Enviar Reporte',
      tapToPhoto:'Toca para tomar foto', retake:'Volver a tomar', submitHint:'Completa todos los campos. El reporte abrirá WhatsApp para adjuntar la foto.',
      reportSubmitted:'Reporte enviado', reportSavedOffline:'Reporte guardado. Se sincronizará cuando haya internet.',
      connectFirst:'Conecta tu granja primero (Ajustes).', fillAllFields:'Por favor completa todos los campos.',
      abToday:'Hoy', abTomorrow:'Mañana', abDays:'días', abPrepDone:'preparación lista',
      abAllDone:'Toda la preparación está lista 🎉', abNoTasks:'Aún no hay tareas de preparación.',
      abMore:'más — ver Esta semana', abOverdue:'Atrasada',
      markedDone:'Hecha', reopenedTask:'Reabierta', undo:'Deshacer',
      justNow:'justo ahora', agoMin:'hace {n} min', agoHour:'hace {n} h',
      saving:'Guardando…', offline:'Sin conexión', offlineWaiting:'Sin conexión — {n} por sincronizar',
      notSavedRetry:'Aún no guardado — reintentando', connecting:'Conectando…', notConnected:'Sin conectar',
      savedOnPhone:'Sin señal — guardado en este teléfono. Se sincronizará cuando vuelva la conexión.',
      showingSaved:'Sin conexión — mostrando los últimos datos guardados.',
      batch:'Lote', day:'Día',
      wxNow:'Ahora', wxHigh:'Máx', wxLow:'Mín', wx_clear:'Despejado', wx_mostlyClear:'Mayormente despejado', wx_partlyCloudy:'Parcialmente nublado', wx_overcast:'Nublado', wx_fog:'Niebla', wx_drizzle:'Llovizna', wx_rain:'Lluvia', wx_heavyRain:'Lluvia fuerte', wx_freezingRain:'Lluvia helada', wx_snow:'Nieve', wx_showers:'Chubascos', wx_thunderstorm:'Tormenta', dcDone:'{d} de {n} hechas', dnDay:'Día', dnTomorrow:'Mañana', dnYesterday:'Ayer', dnPrev:'Día anterior', dnNext:'Día siguiente', dnNoTasks:'sin tareas', dnDone:'{d}/{n} hechas', dnNoTasksOn:'No hay tareas para el {d}.', dnNextTasks:'Próximas tareas: {d} ({n}) →', hrTitleToday:'Hoy', hrHottest:'Más calor: <b>{t}</b> a las <b>{h}</b>', hrCoolest:'Más fresco: <b>{t}</b> a las <b>{h}</b>', hrRain:'Lluvia desde las <b>{s}</b> hasta las <b>{e}</b>', hrUpTo:'hasta {p}%', hrAgain:'otra vez desde las <b>{h}</b>', hrSmall:'Poca probabilidad de lluvia — {p}% cerca de las <b>{h}</b>', hrDry:'No se espera lluvia', hrWindiest:'Más viento: <b>{w}</b> a las <b>{h}</b>', hrLoading:'Cargando pronóstico por hora…', hrError:'No se pudo cargar el pronóstico por hora — revisa tu conexión.', hrMidnight:'medianoche', hrTap:'Toca para ver por hora', wxHeat:'Calor', wxFrost:'Helada', wxStorm:'Tormenta', wxRainLikely:'Probable lluvia', wxWindy:'Ventoso', wxWaiting:'Clima: esperando que el gerente configure la ubicación de la granja.', wxOk:'Clima: {place}', wxErr:"Clima: no se pudo cargar — revisa tu conexión."
    },
    tl: {
      today:'Ngayon', thisWeek:'Ngayong Linggo', upcoming:'Paparating',
      nothingToday:'Walang gawain ngayon.', enjoyQuiet:'Mag-relax muna.',
      allDone:'Tapos na ang lahat ngayon!', hereWhatsOn:'Ito ang mga gawain ngayon.',
      tasksComplete:'gawaing tapos na', auditToday:'May audit ngayon',
      noTasksToday:'Walang naka-schedule na gawain ngayon.', noTasksWeek:'Walang gawain ngayong linggo.',
      noTasksUpcoming:'Walang paparating na gawain.', noAudits:'Walang paparating na audit.',
      upcomingAudits:'Mga Paparating na Audit', settings:'Mga Setting', taskTextSize:'Laki ng titik',
      small:'Maliit', medium:'Katamtaman', large:'Malaki',
      settingsNote:'Ito lang ang magbabago kung paano tumingin sa device na ito. Ang kulay ay sinusunod mula sa pangunahing app.',
      language:'Wika', farmConnection:'Koneksyon ng bukid', connect:'Kumonekta', refreshNow:'I-refresh ngayon',
      farmNamePlaceholder:'hal. Riverside Farm', farmNameNote:'⚠️ Ilagay ang eksaktong pangalan na ibinigay ng may-ari ng bukid.',
      overdueTasks:'Mga huling gawain', gotIt:'Sige', synced:'Na-save', loadingTasks:'Naglo-load ng mga gawain ngayon…',
      connectedFarm:'Konektado — bukid', enterFarmName:'Ilagay ang pangalan na ibinigay ng may-ari ng bukid.',
      reportProblem:'Mag-Report ng Problema', photo:'Litrato',
      whatsTheProblem:'Ano ang problema?', shedNumber:'Numero ng Kulungan',
      whereInShed:'Saan sa kulungan?', yourName:'Pangalan Mo', submitReport:'Isumite ang Report',
      tapToPhoto:'I-tap para kumuha ng litrato', retake:'Kumuha muli', submitHint:'Punan lahat ng field. Bubuksan ang WhatsApp para maidagdag ang litrato.',
      reportSubmitted:'Naisumite ang report', reportSavedOffline:'Nai-save ang report. I-sync kapag may internet.',
      connectFirst:'Kumonekta muna sa bukid (Settings).', fillAllFields:'Punan lahat ng field.',
      abToday:'Ngayon', abTomorrow:'Bukas', abDays:'araw', abPrepDone:'handa na',
      abAllDone:'Tapos na lahat ng paghahanda 🎉', abNoTasks:'Wala pang naka-schedule na paghahanda.',
      abMore:'pa — tingnan sa Ngayong Linggo', abOverdue:'Huli na',
      markedDone:'Tapos na', reopenedTask:'Binuksan muli', undo:'Ibalik',
      justNow:'ngayon lang', agoMin:'{n} min ang nakalipas', agoHour:'{n} oras ang nakalipas',
      saving:'Sine-save…', offline:'Offline', offlineWaiting:'Offline — {n} naghihintay i-sync',
      notSavedRetry:'Hindi pa na-save — sinusubukan ulit', connecting:'Kumokonekta…', notConnected:'Hindi konektado',
      savedOnPhone:'Walang signal — naka-save sa phone na ito. Magsi-sync kapag may internet na.',
      showingSaved:'Walang koneksyon — ipinapakita ang huling na-save na data.',
      batch:'Batch', day:'Araw',
      wxNow:'Ngayon', wxHigh:'Taas', wxLow:'Baba', wx_clear:'Maaliwalas', wx_mostlyClear:'Halos maaliwalas', wx_partlyCloudy:'Bahagyang maulap', wx_overcast:'Maulap', wx_fog:'Hamog', wx_drizzle:'Ambon', wx_rain:'Ulan', wx_heavyRain:'Malakas na ulan', wx_freezingRain:'Nagyeyelong ulan', wx_snow:'Niyebe', wx_showers:'Pag-ulan', wx_thunderstorm:'Bagyong may kidlat', dcDone:'{d} sa {n} tapos', dnDay:'Araw', dnTomorrow:'Bukas', dnYesterday:'Kahapon', dnPrev:'Nakaraang araw', dnNext:'Susunod na araw', dnNoTasks:'walang gawain', dnDone:'{d}/{n} tapos', dnNoTasksOn:'Walang gawain sa {d}.', dnNextTasks:'Susunod na gawain: {d} ({n}) →', hrTitleToday:'Ngayon', hrHottest:'Pinakamainit: <b>{t}</b> sa <b>{h}</b>', hrCoolest:'Pinakamalamig: <b>{t}</b> sa <b>{h}</b>', hrRain:'Uulan mula <b>{s}</b> hanggang <b>{e}</b>', hrUpTo:'hanggang {p}%', hrAgain:'muli mula <b>{h}</b>', hrSmall:'Maliit na tsansa ng ulan — {p}% bandang <b>{h}</b>', hrDry:'Walang inaasahang ulan', hrWindiest:'Pinakamahangin: <b>{w}</b> sa <b>{h}</b>', hrLoading:'Naglo-load ng oras-oras na forecast…', hrError:'Hindi ma-load ang oras-oras na forecast — tingnan ang koneksyon.', hrMidnight:'hatinggabi', hrTap:'I-tap para sa oras-oras', wxHeat:'Init', wxFrost:'Hamog na nagyelo', wxStorm:'Bagyo', wxRainLikely:'Malamang umulan', wxWindy:'Mahangin', wxWaiting:'Panahon: hinihintay na itakda ng manager ang lokasyon ng bukid.', wxOk:'Panahon: {place}', wxErr:"Panahon: hindi ma-load — tingnan ang koneksyon."
    }
  };
  Object.assign(TRANSLATIONS.en, { locWhere:'Where is it?', locShed:'In a shed', locFarm:'Around the farm', shedNumPh:'Shed number, e.g. 3', placePh:'Or type the place, e.g. Pump house', whereExactly:'Where exactly?',
    places:['Feed silos','Water tanks','Generator','Gate & fences','Office','Roads & yard','Incinerator'] });
  Object.assign(TRANSLATIONS.es, { locWhere:'¿Dónde está?', locShed:'En un galpón', locFarm:'En la granja', shedNumPh:'Número de galpón, ej. 3', placePh:'O escribe el lugar, ej. Casa de bombas', whereExactly:'¿Dónde exactamente?',
    places:['Silos de alimento','Tanques de agua','Generador','Portón y cercas','Oficina','Caminos y patio','Incinerador'] });
  Object.assign(TRANSLATIONS.tl, { locWhere:'Nasaan ito?', locShed:'Sa kulungan', locFarm:'Sa paligid ng bukid', shedNumPh:'Numero ng kulungan, hal. 3', placePh:'O i-type ang lugar, hal. Pump house', whereExactly:'Saan mismo?',
    places:['Feed silo','Tangke ng tubig','Generator','Gate at bakod','Opisina','Daan at bakuran','Incinerator'] });
  Object.assign(TRANSLATIONS.en, { you:'you', assignedTo:'Assigned to',
    joinExistsQ:'A worker named "{n}" has already joined this farm. Is that you?', joinSame:"Yes, that's me", joinSameSub:'This phone will be added to {n}.',
    joinDiff:"No, I'm a different person", joinNeedDistinct:'Add your surname or initial so your manager can tell you apart, e.g. "{n} S."',
    joinNameTaken:'"{n}" is already used by another worker. Add your surname or initial.' });
  Object.assign(TRANSLATIONS.es, {
    joinExistsQ:'Ya se unió un trabajador llamado "{n}" a esta granja. ¿Eres tú?', joinSame:'Sí, soy yo', joinSameSub:'Este teléfono se agregará a {n}.',
    joinDiff:'No, soy otra persona', joinNeedDistinct:'Agrega tu apellido o inicial para que tu encargado pueda distinguirte, por ejemplo "{n} S."',
    joinNameTaken:'"{n}" ya lo usa otro trabajador. Agrega tu apellido o inicial.' });
  Object.assign(TRANSLATIONS.tl, {
    joinExistsQ:'May manggagawang nagngangalang "{n}" na sumali na sa bukid na ito. Ikaw ba iyon?', joinSame:'Oo, ako iyon', joinSameSub:'Idadagdag ang phone na ito kay {n}.',
    joinDiff:'Hindi, ibang tao ako', joinNeedDistinct:'Idagdag ang iyong apelyido o inisyal para makilala ka ng iyong manager, halimbawa "{n} S."',
    joinNameTaken:'Ginagamit na ng ibang manggagawa ang "{n}". Idagdag ang iyong apelyido o inisyal.' });
  Object.assign(TRANSLATIONS.es, { you:'tú', assignedTo:'Asignado a' });
  Object.assign(TRANSLATIONS.tl, { you:'ikaw', assignedTo:'Nakatalaga kay' });
  Object.assign(TRANSLATIONS.en, {
    joinTitle:'Join your farm', joinSub:'Enter the farm name and password your manager gave you.',
    joinFarm:'Farm name', joinPw:'Farm password', joinContinue:'Continue', joinChecking:'Checking…',
    joinName:'Your name', joinNameNote:'Your manager will see this name.', joinBtn:'Join farm', joinJoining:'Joining…', joinBack:'Back',
    joinNeedFarm:'Enter the farm name.', joinNeedPw:'Enter the farm password.', joinNeedName:'Enter your name.',
    joinNotFound:'No farm with that name. Check the spelling with your manager.', joinNoCrew:'Your manager hasn\'t set a crew password yet. Ask them to set one, then try again.', farmGone:'This farm was deleted by your manager. Ask them which farm to join now.', joinWrongPw:'That password is not right. Ask your manager for the current one.',
    joinOffline:'Could not reach the farm. Check your internet and try again.', joinFarmOk:'Farm found: {f}',
    joinNoPwYet:'This farm has no password yet, so you can join with just your name.',
    joinRemoved:'You were removed from this farm. Ask your manager for the password to join again.',
    joinFailed:'Could not join right now. Check your internet and try again.', joinWelcome:'Welcome, {n}! You are connected to {f}.',
    connectedAs:'Connected to "{f}" as {n}', leaveFarm:'Leave this farm', leaveConfirm:'Leave this farm? You will need the farm password to join again.'
  });
  Object.assign(TRANSLATIONS.es, {
    joinTitle:'Únete a tu granja', joinSub:'Escribe el nombre de la granja y la contraseña que te dio tu encargado.',
    joinFarm:'Nombre de la granja', joinPw:'Contraseña de la granja', joinContinue:'Continuar', joinChecking:'Verificando…',
    joinName:'Tu nombre', joinNameNote:'Tu encargado verá este nombre.', joinBtn:'Unirme a la granja', joinJoining:'Uniéndote…', joinBack:'Atrás',
    joinNeedFarm:'Escribe el nombre de la granja.', joinNeedPw:'Escribe la contraseña de la granja.', joinNeedName:'Escribe tu nombre.',
    joinNotFound:'No hay ninguna granja con ese nombre. Revisa cómo se escribe con tu encargado.', joinNoCrew:'Tu encargado aún no ha puesto una contraseña para el equipo. Pídele que la ponga y vuelve a intentarlo.', farmGone:'Tu encargado borró esta granja. Pregúntale a qué granja unirte ahora.', joinWrongPw:'La contraseña no es correcta. Pide la contraseña actual a tu encargado.',
    joinOffline:'No se pudo conectar con la granja. Revisa tu internet e inténtalo de nuevo.', joinFarmOk:'Granja encontrada: {f}',
    joinNoPwYet:'Esta granja aún no tiene contraseña, así que puedes unirte solo con tu nombre.',
    joinRemoved:'Te quitaron de esta granja. Pide la contraseña a tu encargado para unirte de nuevo.',
    joinFailed:'No se pudo unir ahora. Revisa tu internet e inténtalo de nuevo.', joinWelcome:'¡Bienvenido, {n}! Estás conectado a {f}.',
    connectedAs:'Conectado a "{f}" como {n}', leaveFarm:'Salir de esta granja', leaveConfirm:'¿Salir de esta granja? Necesitarás la contraseña para unirte de nuevo.'
  });
  Object.assign(TRANSLATIONS.tl, {
    joinTitle:'Sumali sa iyong bukid', joinSub:'Ilagay ang pangalan ng bukid at password na ibinigay ng iyong manager.',
    joinFarm:'Pangalan ng bukid', joinPw:'Password ng bukid', joinContinue:'Magpatuloy', joinChecking:'Sinusuri…',
    joinName:'Iyong pangalan', joinNameNote:'Makikita ng iyong manager ang pangalang ito.', joinBtn:'Sumali sa bukid', joinJoining:'Sumasali…', joinBack:'Bumalik',
    joinNeedFarm:'Ilagay ang pangalan ng bukid.', joinNeedPw:'Ilagay ang password ng bukid.', joinNeedName:'Ilagay ang iyong pangalan.',
    joinNotFound:'Walang bukid na may ganyang pangalan. Itanong sa iyong manager ang tamang baybay.', joinNoCrew:'Wala pang crew password na itinakda ang iyong manager. Hilingin na magtakda siya, saka subukan ulit.', farmGone:'Binura ng iyong manager ang bukid na ito. Itanong kung aling bukid ang sasalihan ngayon.', joinWrongPw:'Mali ang password. Hingin sa iyong manager ang kasalukuyang password.',
    joinOffline:'Hindi maabot ang bukid. Tingnan ang internet at subukan ulit.', joinFarmOk:'Nahanap ang bukid: {f}',
    joinNoPwYet:'Wala pang password ang bukid na ito, kaya puwede kang sumali gamit lang ang pangalan mo.',
    joinRemoved:'Tinanggal ka sa bukid na ito. Hingin sa iyong manager ang password para makasali ulit.',
    joinFailed:'Hindi makasali ngayon. Tingnan ang internet at subukan ulit.', joinWelcome:'Maligayang pagdating, {n}! Konektado ka na sa {f}.',
    connectedAs:'Konektado sa "{f}" bilang {n}', leaveFarm:'Umalis sa bukid na ito', leaveConfirm:'Umalis sa bukid na ito? Kakailanganin mo ang password para makasali ulit.'
  });
  Object.assign(TRANSLATIONS.en, { reportProblem:'Report', report:'Report', inDays:'in {n} days', prepWeek:'prep week' });
  Object.assign(TRANSLATIONS.es, { reportProblem:'Reportar', report:'Reportar', inDays:'en {n} días', prepWeek:'semana de preparación' });
  Object.assign(TRANSLATIONS.tl, { reportProblem:'Mag-report', report:'Mag-report', inDays:'{n} araw pa', prepWeek:'linggo ng paghahanda' });
  TRANSLATIONS.id = {
    today:'Hari ini', thisWeek:'Minggu ini', upcoming:'Mendatang',
    nothingToday:'Tidak ada jadwal hari ini.', enjoyQuiet:'Selamat bersantai.',
    allDone:'Semua selesai hari ini!', hereWhatsOn:'Ini jadwal hari ini.',
    tasksComplete:'tugas selesai', auditToday:'Audit hari ini',
    noTasksToday:'Tidak ada tugas hari ini.', noTasksWeek:'Tidak ada tugas minggu ini.',
    noTasksUpcoming:'Tidak ada tugas mendatang.', noAudits:'Tidak ada audit mendatang.',
    upcomingAudits:'Audit Mendatang', settings:'Pengaturan', taskTextSize:'Ukuran teks tugas',
    small:'Kecil', medium:'Sedang', large:'Besar',
    settingsNote:'Ini hanya mengubah tampilan di perangkat ini. Warna dan tema mengikuti pengaturan manajer di aplikasi utama.',
    language:'Bahasa', farmConnection:'Koneksi peternakan', connect:'Hubungkan', refreshNow:'Muat ulang',
    farmNamePlaceholder:'mis. Peternakan Riverside', farmNameNote:'⚠️ Masukkan nama peternakan persis seperti yang diberikan pemilik.',
    overdueTasks:'Tugas terlambat', gotIt:'Mengerti', synced:'Tersinkron', loadingTasks:'Memuat tugas hari ini…',
    connectedFarm:'Terhubung — peternakan', enterFarmName:'Masukkan nama peternakan yang diberikan pemilik.',
    reportProblem:'Lapor', report:'Lapor', photo:'Foto',
    whatsTheProblem:'Apa masalahnya?', shedNumber:'Nomor kandang',
    whereInShed:'Di bagian mana kandang?', yourName:'Nama Anda', submitReport:'Kirim Laporan',
    tapToPhoto:'Ketuk untuk ambil foto', retake:'Ulangi', submitHint:'Isi semua kolom untuk mengirim. Laporan akan membuka WhatsApp agar Anda bisa melampirkan foto.',
    reportSubmitted:'Laporan terkirim', reportSavedOffline:'Laporan disimpan. Akan disinkronkan saat online.',
    connectFirst:'Hubungkan ke peternakan dulu (Pengaturan).', fillAllFields:'Harap isi semua kolom.',
    abToday:'Hari ini', abTomorrow:'Besok', abDays:'hari', abPrepDone:'persiapan selesai',
    abAllDone:'Semua tugas persiapan selesai 🎉', abNoTasks:'Belum ada tugas persiapan.',
    abMore:'lagi — lihat Minggu ini', abOverdue:'Terlambat',
    markedDone:'Ditandai selesai', reopenedTask:'Dibuka lagi', undo:'Batalkan',
    justNow:'baru saja', agoMin:'{n} mnt lalu', agoHour:'{n} jam lalu',
    saving:'Menyimpan…', offline:'Offline', offlineWaiting:'Offline — {n} menunggu sinkron',
    notSavedRetry:'Belum tersimpan — mencoba lagi', connecting:'Menghubungkan…', notConnected:'Tidak terhubung',
    savedOnPhone:'Tidak ada sinyal — disimpan di HP ini. Akan disinkronkan saat online lagi.',
    showingSaved:'Tidak ada koneksi — menampilkan data terakhir yang tersimpan.',
    batch:'Batch', day:'Hari',
    wxNow:'Sekarang', wxHigh:'Maks', wxLow:'Min', wx_clear:'Cerah', wx_mostlyClear:'Sebagian besar cerah', wx_partlyCloudy:'Berawan sebagian', wx_overcast:'Mendung', wx_fog:'Kabut', wx_drizzle:'Gerimis', wx_rain:'Hujan', wx_heavyRain:'Hujan lebat', wx_freezingRain:'Hujan beku', wx_snow:'Salju', wx_showers:'Hujan lokal', wx_thunderstorm:'Badai petir',
    dcDone:'{d} dari {n} selesai', dnDay:'Hari', dnTomorrow:'Besok', dnYesterday:'Kemarin', dnPrev:'Hari sebelumnya', dnNext:'Hari berikutnya', dnNoTasks:'tidak ada tugas', dnDone:'{d}/{n} selesai', dnNoTasksOn:'Tidak ada tugas pada {d}.', dnNextTasks:'Tugas berikutnya: {d} ({n}) →',
    hrTitleToday:'Hari ini', hrHottest:'Terpanas: <b>{t}</b> pukul <b>{h}</b>', hrCoolest:'Terdingin: <b>{t}</b> pukul <b>{h}</b>', hrRain:'Hujan dari <b>{s}</b> sampai <b>{e}</b>', hrUpTo:'hingga {p}%', hrAgain:'lagi mulai <b>{h}</b>', hrSmall:'Sedikit kemungkinan hujan — {p}% sekitar <b>{h}</b>', hrDry:'Tidak ada hujan', hrWindiest:'Angin terkencang: <b>{w}</b> pukul <b>{h}</b>', hrLoading:'Memuat prakiraan per jam…', hrError:'Tidak dapat memuat prakiraan per jam — periksa koneksi Anda.', hrMidnight:'tengah malam', hrTap:'Ketuk untuk prakiraan per jam',
    wxHeat:'Panas', wxFrost:'Embun beku', wxStorm:'Badai', wxRainLikely:'Kemungkinan hujan', wxWindy:'Berangin', wxWaiting:'Cuaca: menunggu manajer mengatur lokasi peternakan.', wxOk:'Cuaca: {place}', wxErr:'Cuaca: tidak dapat dimuat — periksa koneksi Anda.',
    locWhere:'Di mana?', locShed:'Di kandang', locFarm:'Di sekitar peternakan', shedNumPh:'Nomor kandang, mis. 3', placePh:'Atau ketik tempatnya, mis. Rumah pompa', whereExactly:'Tepatnya di mana?',
    places:['Silo pakan','Tangki air','Genset','Gerbang & pagar','Kantor','Jalan & halaman','Insinerator'],
    you:'Anda', assignedTo:'Ditugaskan ke',
    joinExistsQ:'Pekerja bernama "{n}" sudah bergabung di peternakan ini. Apakah itu Anda?', joinSame:'Ya, itu saya', joinSameSub:'HP ini akan ditambahkan ke {n}.',
    joinDiff:'Bukan, saya orang lain', joinNeedDistinct:'Tambahkan nama belakang atau inisial agar manajer bisa membedakan Anda, mis. "{n} S."',
    joinNameTaken:'"{n}" sudah dipakai pekerja lain. Tambahkan nama belakang atau inisial.',
    joinTitle:'Gabung ke peternakan', joinSub:'Masukkan nama peternakan dan kata sandi dari manajer Anda.',
    joinFarm:'Nama peternakan', joinPw:'Kata sandi peternakan', joinContinue:'Lanjut', joinChecking:'Memeriksa…',
    joinName:'Nama Anda', joinNameNote:'Manajer Anda akan melihat nama ini.', joinBtn:'Gabung', joinJoining:'Bergabung…', joinBack:'Kembali',
    joinNeedFarm:'Masukkan nama peternakan.', joinNeedPw:'Masukkan kata sandi peternakan.', joinNeedName:'Masukkan nama Anda.',
    joinNotFound:'Tidak ada peternakan dengan nama itu. Cek ejaannya dengan manajer Anda.', joinNoCrew:'Manajer Anda belum membuat kata sandi kru. Minta dia membuatnya, lalu coba lagi.', farmGone:'Peternakan ini sudah dihapus oleh manajer Anda. Tanyakan peternakan mana yang harus Anda ikuti sekarang.', joinWrongPw:'Kata sandi salah. Minta kata sandi terbaru ke manajer Anda.',
    joinOffline:'Tidak dapat terhubung ke peternakan. Periksa internet dan coba lagi.', joinFarmOk:'Peternakan ditemukan: {f}',
    joinNoPwYet:'Peternakan ini belum punya kata sandi, jadi Anda bisa bergabung hanya dengan nama.',
    joinRemoved:'Anda telah dikeluarkan dari peternakan ini. Minta kata sandi ke manajer untuk bergabung lagi.',
    joinFailed:'Tidak dapat bergabung sekarang. Periksa internet dan coba lagi.', joinWelcome:'Selamat datang, {n}! Anda terhubung ke {f}.',
    connectedAs:'Terhubung ke "{f}" sebagai {n}', leaveFarm:'Keluar dari peternakan ini', leaveConfirm:'Keluar dari peternakan ini? Anda perlu kata sandi untuk bergabung lagi.',
    inDays:'{n} hari lagi', prepWeek:'minggu persiapan'
  };
  Object.assign(TRANSLATIONS.en, {"ssOk": "✓ Saved", "ssSaving": "Saving…", "ssOffline": "Offline", "ssError": "Retrying", "ssLocal": "Not connected", "comingUp": "Coming up", "optional": "(optional)", "needPrefix": "Still needed:", "needPhoto": "photo", "needType": "problem type", "needPlace": "where it is", "needName": "your name", "submitHint": "Ready. Tap Submit — WhatsApp opens so you can send it to your manager.", "doneCount": "{n} done", "allDone": "All done for today!", "overdueIntro": "You have {n} task(s) from past days still open. Mark them done below if they're finished, or tell your manager so they can move them.", "footer": "Cluckwise Crew — mark tasks done, report", "loadErrTitle": "Couldn't load your data", "loadErrText": "Check your internet connection, or that your farm name is still correct.", "tryAgain": "Try again", "openSettings": "Open Settings", "version": "version", "readFail": "Could not read that data.", "noDataYet": "No data found for that farm name yet.", "refreshed": "Refreshed from the latest data.", "refreshFail": "Could not refresh — check your connection.", "connectToSave": "Connect in Settings to save changes.", "highPriority": "High priority", "pt_Feed": "Feed", "pt_Water": "Water", "pt_Fan": "Fan", "pt_Cooling": "Cooling", "pt_Curtain": "Curtain", "pt_Lighting": "Lighting", "pt_Equipment": "Equipment", "pt_Safety": "Safety", "pt_Biosecurity": "Biosecurity", "pt_Other": "Other"});
  Object.assign(TRANSLATIONS.es, {"ssOk": "✓ Guardado", "ssSaving": "Guardando…", "ssOffline": "Sin conexión", "ssError": "Reintentando", "ssLocal": "Sin conectar", "comingUp": "Próximamente", "optional": "(opcional)", "needPrefix": "Falta:", "needPhoto": "foto", "needType": "tipo de problema", "needPlace": "dónde está", "needName": "tu nombre", "submitHint": "Listo. Toca Enviar — se abre WhatsApp para mandarlo a tu encargado.", "doneCount": "{n} hechas", "allDone": "¡Todo listo por hoy!", "overdueIntro": "Tienes {n} tarea(s) de días pasados sin terminar. Márcalas abajo si ya están hechas, o avisa a tu encargado para que las mueva.", "footer": "Cluckwise Crew — marca tareas, reporta", "loadErrTitle": "No se pudieron cargar tus datos", "loadErrText": "Revisa tu conexión a internet o que el nombre de la granja sea correcto.", "tryAgain": "Intentar de nuevo", "openSettings": "Abrir ajustes", "version": "versión", "readFail": "No se pudieron leer los datos.", "noDataYet": "Aún no hay datos para esa granja.", "refreshed": "Actualizado con los datos más recientes.", "refreshFail": "No se pudo actualizar — revisa tu conexión.", "connectToSave": "Conéctate en Ajustes para guardar cambios.", "highPriority": "Prioridad alta", "pt_Feed": "Alimento", "pt_Water": "Agua", "pt_Fan": "Ventilador", "pt_Cooling": "Enfriamiento", "pt_Curtain": "Cortina", "pt_Lighting": "Luces", "pt_Equipment": "Equipo", "pt_Safety": "Seguridad", "pt_Biosecurity": "Bioseguridad", "pt_Other": "Otro"});
  Object.assign(TRANSLATIONS.tl, {"ssOk": "✓ Na-save", "ssSaving": "Sine-save…", "ssOffline": "Offline", "ssError": "Sinusubukan ulit", "ssLocal": "Hindi konektado", "comingUp": "Paparating", "optional": "(opsyonal)", "needPrefix": "Kulang pa:", "needPhoto": "litrato", "needType": "uri ng problema", "needPlace": "kung saan", "needName": "iyong pangalan", "submitHint": "Handa na. I-tap ang Submit — magbubukas ang WhatsApp para maipadala mo sa manager.", "doneCount": "{n} tapos", "allDone": "Tapos na lahat ngayong araw!", "overdueIntro": "May {n} gawain ka mula sa mga nakaraang araw na hindi pa tapos. Markahan sa ibaba kung tapos na, o sabihan ang manager para mailipat.", "footer": "Cluckwise Crew — markahan ang gawain, mag-report", "loadErrTitle": "Hindi ma-load ang data mo", "loadErrText": "Tingnan ang internet, o kung tama pa ang pangalan ng bukid.", "tryAgain": "Subukan ulit", "openSettings": "Buksan ang Settings", "version": "bersyon", "readFail": "Hindi mabasa ang data.", "noDataYet": "Wala pang data para sa bukid na iyan.", "refreshed": "Na-refresh na.", "refreshFail": "Hindi ma-refresh — tingnan ang koneksyon.", "connectToSave": "Kumonekta sa Settings para ma-save.", "highPriority": "Mahalaga", "pt_Feed": "Pakain", "pt_Water": "Tubig", "pt_Fan": "Bentilador", "pt_Cooling": "Pampalamig", "pt_Curtain": "Kurtina", "pt_Lighting": "Ilaw", "pt_Equipment": "Kagamitan", "pt_Safety": "Kaligtasan", "pt_Biosecurity": "Biosecurity", "pt_Other": "Iba pa"});
  Object.assign(TRANSLATIONS.id, {"ssOk": "✓ Tersimpan", "ssSaving": "Menyimpan…", "ssOffline": "Offline", "ssError": "Mencoba lagi", "ssLocal": "Belum terhubung", "comingUp": "Akan datang", "optional": "(opsional)", "needPrefix": "Masih perlu:", "needPhoto": "foto", "needType": "jenis masalah", "needPlace": "lokasinya", "needName": "nama Anda", "submitHint": "Siap. Ketuk Kirim — WhatsApp terbuka agar Anda bisa mengirimnya ke manajer.", "doneCount": "{n} selesai", "allDone": "Semua selesai hari ini!", "overdueIntro": "Ada {n} tugas dari hari sebelumnya yang belum selesai. Tandai di bawah jika sudah selesai, atau beri tahu manajer agar dipindahkan.", "footer": "Cluckwise Crew — tandai tugas, lapor", "loadErrTitle": "Data tidak dapat dimuat", "loadErrText": "Periksa koneksi internet, atau pastikan nama peternakan masih benar.", "tryAgain": "Coba lagi", "openSettings": "Buka Pengaturan", "version": "versi", "readFail": "Data tidak dapat dibaca.", "noDataYet": "Belum ada data untuk peternakan itu.", "refreshed": "Diperbarui dengan data terbaru.", "refreshFail": "Tidak dapat memperbarui — periksa koneksi.", "connectToSave": "Hubungkan di Pengaturan untuk menyimpan.", "highPriority": "Prioritas tinggi", "pt_Feed": "Pakan", "pt_Water": "Air", "pt_Fan": "Kipas", "pt_Cooling": "Pendingin", "pt_Curtain": "Tirai", "pt_Lighting": "Lampu", "pt_Equipment": "Peralatan", "pt_Safety": "Keselamatan", "pt_Biosecurity": "Biosekuriti", "pt_Other": "Lainnya"});
  Object.assign(TRANSLATIONS.en, {"pt_feedSpill": "Feed spill", "pt_feederLine": "Feeder line / auger", "pt_waterLeak": "Water leak", "pt_fan": "Fan", "pt_popDoor": "Pop door", "pt_silo": "Silo", "pt_safety": "Safety", "pt_lighting": "Lighting", "pt_electricity": "Electricity", "pt_biosecurity": "Biosecurity", "pt_other": "Others", "otherPh": "Type the problem, e.g. Broken gate", "needOther": "what the problem is"});
  Object.assign(TRANSLATIONS.es, {"pt_feedSpill": "Alimento derramado", "pt_feederLine": "Línea de comederos / sinfín", "pt_waterLeak": "Fuga de agua", "pt_fan": "Ventilador", "pt_popDoor": "Trampilla", "pt_silo": "Silo", "pt_safety": "Seguridad", "pt_lighting": "Luces", "pt_electricity": "Electricidad", "pt_biosecurity": "Bioseguridad", "pt_other": "Otros", "otherPh": "Escribe el problema, ej. Portón roto", "needOther": "cuál es el problema"});
  Object.assign(TRANSLATIONS.tl, {"pt_feedSpill": "Natapong pakain", "pt_feederLine": "Feeder line / auger", "pt_waterLeak": "Tagas ng tubig", "pt_fan": "Bentilador", "pt_popDoor": "Pop door", "pt_silo": "Silo", "pt_safety": "Kaligtasan", "pt_lighting": "Ilaw", "pt_electricity": "Kuryente", "pt_biosecurity": "Biosecurity", "pt_other": "Iba pa", "otherPh": "I-type ang problema, hal. Sirang gate", "needOther": "kung ano ang problema"});
  Object.assign(TRANSLATIONS.id, {"pt_feedSpill": "Pakan tumpah", "pt_feederLine": "Jalur pakan / auger", "pt_waterLeak": "Air bocor", "pt_fan": "Kipas", "pt_popDoor": "Pop door", "pt_silo": "Silo", "pt_safety": "Keselamatan", "pt_lighting": "Lampu", "pt_electricity": "Listrik", "pt_biosecurity": "Biosekuriti", "pt_other": "Lainnya", "otherPh": "Ketik masalahnya, mis. Gerbang rusak", "needOther": "apa masalahnya"});
  Object.assign(TRANSLATIONS.en, {"notesPh": "e.g. Back left corner, near feeder line 2"});
  Object.assign(TRANSLATIONS.es, {"notesPh": "ej. Esquina trasera izquierda, cerca de la línea 2"});
  Object.assign(TRANSLATIONS.tl, {"notesPh": "hal. Likod na kaliwang sulok, malapit sa feeder line 2"});
  Object.assign(TRANSLATIONS.id, {"notesPh": "mis. Pojok kiri belakang, dekat jalur pakan 2"});
  Object.assign(TRANSLATIONS.en, {"urgLabel": "How urgent?", "urgNormal": "Can wait", "urgUrgent": "Urgent — fix now", "submitHint": "Ready. Tap Submit to send it to your manager.", "reportSubmitted": "Report sent to your manager"});
  Object.assign(TRANSLATIONS.es, {"urgLabel": "¿Qué tan urgente?", "urgNormal": "Puede esperar", "urgUrgent": "Urgente — arreglar ya", "submitHint": "Listo. Toca Enviar para mandarlo a tu encargado.", "reportSubmitted": "Reporte enviado a tu encargado"});
  Object.assign(TRANSLATIONS.tl, {"urgLabel": "Gaano kaapurahan?", "urgNormal": "Puwedeng maghintay", "urgUrgent": "Apurahan — ayusin ngayon", "submitHint": "Handa na. I-tap ang Submit para maipadala sa manager.", "reportSubmitted": "Naipadala na ang report sa manager"});
  Object.assign(TRANSLATIONS.id, {"urgLabel": "Seberapa mendesak?", "urgNormal": "Bisa menunggu", "urgUrgent": "Mendesak — perbaiki sekarang", "submitHint": "Siap. Ketuk Kirim untuk mengirim ke manajer Anda.", "reportSubmitted": "Laporan terkirim ke manajer"});
  Object.assign(TRANSLATIONS.en, {"navBatch": "Batch", "navMenu": "Menu", "bpNone": "No batch is running right now.", "bpNext": "Next: batch #{b} starts {d}.", "bpLastDay": "Last day", "bpDaysLeft": "{n} days left", "bpOf": "of {n}", "bpPlaced": "Placed", "bpCleanout": "Clean-out", "bpSheds": "Sheds", "bpShed": "Shed", "bpCleaned": "Cleaned out", "bpComingUp": "Coming up in this batch", "bpNothing": "Nothing else scheduled for this batch.", "bpTasksDone": "{d} of {n} batch tasks done"});
  Object.assign(TRANSLATIONS.es, {"navBatch": "Lote", "navMenu": "Menú", "bpNone": "No hay ningún lote activo ahora.", "bpNext": "Próximo: lote #{b} empieza el {d}.", "bpLastDay": "Último día", "bpDaysLeft": "faltan {n} días", "bpOf": "de {n}", "bpPlaced": "Ingreso", "bpCleanout": "Limpieza", "bpSheds": "Galpones", "bpShed": "Galpón", "bpCleaned": "Limpio", "bpComingUp": "Próximamente en este lote", "bpNothing": "No hay nada más programado para este lote.", "bpTasksDone": "{d} de {n} tareas del lote hechas"});
  Object.assign(TRANSLATIONS.tl, {"navBatch": "Batch", "navMenu": "Menu", "bpNone": "Walang batch na tumatakbo ngayon.", "bpNext": "Susunod: batch #{b} sa {d}.", "bpLastDay": "Huling araw", "bpDaysLeft": "{n} araw pa", "bpOf": "sa {n}", "bpPlaced": "Inilagay", "bpCleanout": "Clean-out", "bpSheds": "Mga kulungan", "bpShed": "Kulungan", "bpCleaned": "Tapos na ang clean-out", "bpComingUp": "Paparating sa batch na ito", "bpNothing": "Wala nang iba pang naka-schedule sa batch na ito.", "bpTasksDone": "{d} sa {n} gawain ng batch ang tapos"});
  Object.assign(TRANSLATIONS.id, {"navBatch": "Batch", "navMenu": "Menu", "bpNone": "Tidak ada batch yang berjalan saat ini.", "bpNext": "Berikutnya: batch #{b} mulai {d}.", "bpLastDay": "Hari terakhir", "bpDaysLeft": "{n} hari lagi", "bpOf": "dari {n}", "bpPlaced": "Masuk", "bpCleanout": "Bersih kandang", "bpSheds": "Kandang", "bpShed": "Kandang", "bpCleaned": "Sudah dibersihkan", "bpComingUp": "Akan datang di batch ini", "bpNothing": "Tidak ada jadwal lain untuk batch ini.", "bpTasksDone": "{d} dari {n} tugas batch selesai"});
  Object.assign(TRANSLATIONS.en, {"bpBirds": "Birds", "bpBirdsTotal": "Birds placed", "bpPlacedLbl": "at placement", "bpBirdsNow": "Birds now", "bpPicked": "{n} picked up", "bpOnFarm": "on the farm", "bpMortality": "Mortality", "bpMortBirds": "{n} birds", "bpUpdated": "updated {d}", "bpNotLinked": "Cluckwise doesn't keep bird numbers.", "bpNoBirds": "Bird numbers aren't available for this batch yet.", "bpLoading": "Loading bird numbers…", "bpShedsTitle": "Shed age & clean-out", "bpAge": "Age", "bpAudits": "Audits & events", "bpNoEvents": "No audits or events coming up."});
  Object.assign(TRANSLATIONS.es, {"bpBirds": "Aves", "bpBirdsTotal": "Aves ingresadas", "bpPlacedLbl": "al ingreso", "bpBirdsNow": "Aves ahora", "bpPicked": "{n} retiradas", "bpOnFarm": "en la granja", "bpMortality": "Mortalidad", "bpMortBirds": "{n} aves", "bpUpdated": "actualizado {d}", "bpNotLinked": "Cluckwise no guarda las cifras de aves.", "bpNoBirds": "Aún no hay cifras de aves para este lote.", "bpLoading": "Cargando cifras de aves…", "bpShedsTitle": "Edad y limpieza por galpón", "bpAge": "Edad", "bpAudits": "Auditorías y eventos", "bpNoEvents": "No hay auditorías ni eventos próximos."});
  Object.assign(TRANSLATIONS.tl, {"bpBirds": "Ibon", "bpBirdsTotal": "Mga ibong inilagay", "bpPlacedLbl": "sa simula", "bpBirdsNow": "Mga ibon ngayon", "bpPicked": "{n} nakuha na", "bpOnFarm": "nasa bukid", "bpMortality": "Namatay", "bpMortBirds": "{n} ibon", "bpUpdated": "na-update {d}", "bpNotLinked": "Hindi itinatago ng Cluckwise ang bilang ng ibon.", "bpNoBirds": "Wala pang bilang ng ibon para sa batch na ito.", "bpLoading": "Nilo-load ang bilang ng ibon…", "bpShedsTitle": "Edad at clean-out ng kulungan", "bpAge": "Edad", "bpAudits": "Mga audit at event", "bpNoEvents": "Walang paparating na audit o event."});
  Object.assign(TRANSLATIONS.id, {"bpBirds": "Ayam", "bpBirdsTotal": "Ayam masuk", "bpPlacedLbl": "saat masuk", "bpBirdsNow": "Ayam sekarang", "bpPicked": "{n} sudah dipanen", "bpOnFarm": "di peternakan", "bpMortality": "Kematian", "bpMortBirds": "{n} ekor", "bpUpdated": "diperbarui {d}", "bpNotLinked": "Cluckwise tidak menyimpan jumlah ayam.", "bpNoBirds": "Jumlah ayam untuk batch ini belum tersedia.", "bpLoading": "Memuat jumlah ayam…", "bpShedsTitle": "Umur & bersih kandang", "bpAge": "Umur", "bpAudits": "Audit & acara", "bpNoEvents": "Tidak ada audit atau acara mendatang."});
  Object.assign(TRANSLATIONS.en, {"fkTitle": "Farm password", "fkText": "Your farm now uses a password. Enter it once on this phone.", "fkLocked": "This farm is locked. Enter the farm password once on this phone to keep working.", "fkOut": "This phone was signed out by your manager. Enter the farm password to join again.", "fkLabel": "Farm password", "fkBtn": "Continue", "fkLater": "Later", "fkWrong": "Incorrect password.", "fkWait": "Too many incorrect attempts. Please try again in {m} minutes.", "fkOffline": "Unable to connect. Check your connection and try again.", "fkNoSetup": "Passwords are not enabled for this farm.", "fkDone": "Done. You're connected.", "fkLeft": "{n} attempts remaining.", "fkLeft1": "1 attempt remaining.", "fkWait1": "Too many incorrect attempts. Please try again in 1 minute."});
  Object.assign(TRANSLATIONS.es, {"fkTitle": "Contraseña de la granja", "fkText": "Tu granja ahora usa una contraseña. Escríbela una vez en este teléfono.", "fkLocked": "Esta granja está bloqueada. Escribe la contraseña de la granja una vez en este teléfono para seguir.", "fkOut": "Tu encargado cerró la sesión de este teléfono. Escribe la contraseña de la granja para volver a entrar.", "fkLabel": "Contraseña de la granja", "fkBtn": "Continuar", "fkLater": "Más tarde", "fkWrong": "Contraseña incorrecta.", "fkWait": "Demasiados intentos incorrectos. Vuelve a intentarlo en {m} minutos.", "fkOffline": "No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.", "fkNoSetup": "Esta granja no tiene contraseñas activadas.", "fkDone": "Listo. Estás conectado.", "fkLeft": "Quedan {n} intentos.", "fkLeft1": "Queda 1 intento.", "fkWait1": "Demasiados intentos incorrectos. Vuelve a intentarlo en 1 minuto."});
  Object.assign(TRANSLATIONS.tl, {"fkTitle": "Password ng bukid", "fkText": "May password na ang bukid ninyo. Ilagay ito nang isang beses sa phone na ito.", "fkLocked": "Naka-lock ang bukid. Ilagay ang password ng bukid nang isang beses sa phone na ito para makapagpatuloy.", "fkOut": "Inalis ng manager mo ang phone na ito. Ilagay ang password ng bukid para makasali ulit.", "fkLabel": "Password ng bukid", "fkBtn": "Tuloy", "fkLater": "Mamaya", "fkWrong": "Mali ang password.", "fkWait": "Masyadong maraming maling subok. Subukan ulit pagkalipas ng {m} minuto.", "fkOffline": "Hindi makakonekta. Tingnan ang koneksyon at subukan ulit.", "fkNoSetup": "Walang naka-on na password ang bukid na ito.", "fkDone": "Ayos na. Konektado ka na.", "fkLeft": "{n} subok na lang ang natitira.", "fkLeft1": "1 subok na lang ang natitira.", "fkWait1": "Masyadong maraming maling subok. Subukan ulit pagkalipas ng 1 minuto."});
  Object.assign(TRANSLATIONS.id, {"fkTitle": "Kata sandi peternakan", "fkText": "Peternakan kamu sekarang memakai kata sandi. Masukkan sekali di ponsel ini.", "fkLocked": "Peternakan ini dikunci. Masukkan kata sandi peternakan sekali di ponsel ini untuk lanjut.", "fkOut": "Manajer kamu mengeluarkan ponsel ini. Masukkan kata sandi peternakan untuk bergabung lagi.", "fkLabel": "Kata sandi peternakan", "fkBtn": "Lanjut", "fkLater": "Nanti", "fkWrong": "Kata sandi salah.", "fkWait": "Terlalu banyak percobaan yang salah. Silakan coba lagi dalam {m} menit.", "fkOffline": "Tidak dapat terhubung. Periksa koneksi kamu lalu coba lagi.", "fkNoSetup": "Kata sandi belum diaktifkan untuk peternakan ini.", "fkDone": "Selesai. Kamu sudah terhubung.", "fkLeft": "Sisa {n} percobaan.", "fkLeft1": "Sisa 1 percobaan.", "fkWait1": "Terlalu banyak percobaan yang salah. Silakan coba lagi dalam 1 menit."});
  Object.assign(TRANSLATIONS.en, {"backToToday": "Back to today"});
  Object.assign(TRANSLATIONS.es, {"backToToday": "Volver a hoy"});
  Object.assign(TRANSLATIONS.tl, {"backToToday": "Bumalik sa ngayon"});
  Object.assign(TRANSLATIONS.id, {"backToToday": "Kembali ke hari ini"});
  Object.assign(TRANSLATIONS.en, {"bpDayN": "Day {n}"});
  Object.assign(TRANSLATIONS.es, {"bpDayN": "Día {n}"});
  Object.assign(TRANSLATIONS.tl, {"bpDayN": "Araw {n}"});
  Object.assign(TRANSLATIONS.id, {"bpDayN": "Hari {n}"});
  Object.assign(TRANSLATIONS.en, {"noteLbl": "Note", "sortSort": "Sort", "sortAZ": "A–Z", "sortTip": "Sort by name (urgent tasks stay on top)", "sortOnMsg": "Sorted A–Z · urgent tasks stay on top", "sortOffMsg": "Back to the manager's order"});
  Object.assign(TRANSLATIONS.es, {"noteLbl": "Nota", "sortSort": "Ordenar", "sortAZ": "A–Z", "sortTip": "Ordenar por nombre (las urgentes quedan arriba)", "sortOnMsg": "Orden A–Z · las urgentes quedan arriba", "sortOffMsg": "Orden del encargado"});
  Object.assign(TRANSLATIONS.tl, {"noteLbl": "Tala", "sortSort": "Ayusin", "sortAZ": "A–Z", "sortTip": "Ayusin ayon sa pangalan (nasa itaas ang urgent)", "sortOnMsg": "Naka-A–Z · nasa itaas ang urgent", "sortOffMsg": "Balik sa ayos ng manager"});
  Object.assign(TRANSLATIONS.id, {"noteLbl": "Catatan", "sortSort": "Urutkan", "sortAZ": "A–Z", "sortTip": "Urutkan menurut nama (tugas penting tetap di atas)", "sortOnMsg": "Urut A–Z · tugas penting tetap di atas", "sortOffMsg": "Kembali ke urutan manajer"});
  Object.assign(TRANSLATIONS.en, {"mcLocked": "Finish the {n} maintenance job(s) first"});
  Object.assign(TRANSLATIONS.en, {"mcTitle": "Maintenance for today", "mcTitleDay": "Maintenance", "mcSub": "The maintenance jobs set for today. Tap a photo to see it full size.", "mcBack": "Today's tasks", "mcLeft": "to do", "mcDoneN": "done", "mcDone": "Done checking", "mcDoneSub": "Ticks the check and goes back to Today", "mcBackOnly": "Back to today's tasks", "mcEmpty": "No maintenance jobs set for today.", "mcAllDone": "All maintenance jobs done.", "mcAllDoneShort": "All done", "mcNone": "None set", "mcCard": "Maintenance for today"});
  Object.assign(TRANSLATIONS.es, {"mcLocked": "Termina primero los {n} trabajo(s) de mantenimiento"});
  Object.assign(TRANSLATIONS.es, {"mcTitle": "Mantenimiento de hoy", "mcTitleDay": "Mantenimiento", "mcSub": "Los trabajos de mantenimiento de hoy. Toca una foto para verla completa.", "mcBack": "Tareas de hoy", "mcLeft": "pendientes", "mcDoneN": "hechos", "mcDone": "Revisión hecha", "mcDoneSub": "Marca la revisión y vuelve a Hoy", "mcBackOnly": "Volver a las tareas de hoy", "mcEmpty": "No hay trabajos de mantenimiento para hoy.", "mcAllDone": "Todo el mantenimiento está hecho.", "mcAllDoneShort": "Todo hecho", "mcNone": "Ninguno", "mcCard": "Mantenimiento de hoy"});
  Object.assign(TRANSLATIONS.tl, {"mcLocked": "Tapusin muna ang {n} maintenance na gawain"});
  Object.assign(TRANSLATIONS.tl, {"mcTitle": "Maintenance ngayong araw", "mcTitleDay": "Maintenance", "mcSub": "Ang mga maintenance na gawain ngayong araw. I-tap ang litrato para makita nang buo.", "mcBack": "Mga gawain ngayon", "mcLeft": "gagawin", "mcDoneN": "tapos", "mcDone": "Tapos nang tingnan", "mcDoneSub": "Itsi-tsek ito at babalik sa Ngayon", "mcBackOnly": "Bumalik sa mga gawain ngayon", "mcEmpty": "Walang maintenance na gawain ngayong araw.", "mcAllDone": "Tapos na lahat ng maintenance.", "mcAllDoneShort": "Tapos lahat", "mcNone": "Wala", "mcCard": "Maintenance ngayong araw"});
  Object.assign(TRANSLATIONS.id, {"mcLocked": "Selesaikan dulu {n} pekerjaan perawatan"});
  Object.assign(TRANSLATIONS.id, {"mcTitle": "Perawatan hari ini", "mcTitleDay": "Perawatan", "mcSub": "Pekerjaan perawatan untuk hari ini. Ketuk foto untuk melihat ukuran penuh.", "mcBack": "Tugas hari ini", "mcLeft": "belum", "mcDoneN": "selesai", "mcDone": "Selesai dicek", "mcDoneSub": "Mencentang cek ini dan kembali ke Hari ini", "mcBackOnly": "Kembali ke tugas hari ini", "mcEmpty": "Tidak ada pekerjaan perawatan hari ini.", "mcAllDone": "Semua perawatan selesai.", "mcAllDoneShort": "Semua selesai", "mcNone": "Tidak ada", "mcCard": "Perawatan hari ini"});
  Object.assign(TRANSLATIONS.en, {"mcTitleDay": "Maintenance", "mcSub": "Repair jobs in progress. Tap Mark fixed when a job is done.", "mcEmpty": "No repair jobs in progress.", "mcAllDone": "All repair jobs fixed.", "mcFixedBtn": "Mark fixed", "mcUndo": "Undo", "mcJob": "Repair job", "mcDueToday": "Due today", "mcOverdue": "Overdue · was due {d}", "mcDueOn": "Due {d}", "mcLocked": "Finish the {n} repair job(s) first"});
  Object.assign(TRANSLATIONS.es, {"mcTitleDay": "Mantenimiento", "mcSub": "Reparaciones en curso. Toca Marcar arreglado cuando termines una.", "mcEmpty": "No hay reparaciones en curso.", "mcAllDone": "Todas las reparaciones arregladas.", "mcFixedBtn": "Marcar arreglado", "mcUndo": "Deshacer", "mcJob": "Reparación", "mcDueToday": "Para hoy", "mcOverdue": "Atrasado · era para {d}", "mcDueOn": "Para {d}", "mcLocked": "Termina primero las {n} reparación(es)"});
  Object.assign(TRANSLATIONS.tl, {"mcTitleDay": "Maintenance", "mcSub": "Mga repair na ginagawa pa. I-tap ang Markahang naayos kapag tapos.", "mcEmpty": "Walang repair na ginagawa.", "mcAllDone": "Naayos na lahat ng repair.", "mcFixedBtn": "Markahang naayos", "mcUndo": "Ibalik", "mcJob": "Repair", "mcDueToday": "Ngayong araw", "mcOverdue": "Lampas na · dapat noong {d}", "mcDueOn": "Sa {d}", "mcLocked": "Tapusin muna ang {n} repair"});
  Object.assign(TRANSLATIONS.id, {"mcTitleDay": "Perawatan", "mcSub": "Perbaikan yang sedang berjalan. Ketuk Tandai selesai jika sudah beres.", "mcEmpty": "Tidak ada perbaikan yang berjalan.", "mcAllDone": "Semua perbaikan selesai.", "mcFixedBtn": "Tandai selesai", "mcUndo": "Batal", "mcJob": "Perbaikan", "mcDueToday": "Hari ini", "mcOverdue": "Terlambat · seharusnya {d}", "mcDueOn": "Untuk {d}", "mcLocked": "Selesaikan dulu {n} perbaikan"});
  Object.assign(TRANSLATIONS.en, {"navGuide": "Guide", "issTitle": "Issues", "issMine": "Mine", "issAll": "All farm", "issOpenN": "{n} open", "issNone": "No open issues", "issNoneMine": "You haven't sent any reports yet.", "issOpen": "Open", "issProgress": "In progress", "issResolved": "Resolved", "issFixed": "Fixed"});
  Object.assign(TRANSLATIONS.es, {"navGuide": "Guía", "issTitle": "Problemas", "issMine": "Míos", "issAll": "Toda la granja", "issOpenN": "{n} abiertos", "issNone": "No hay problemas abiertos", "issNoneMine": "Aún no has enviado reportes.", "issOpen": "Abierto", "issProgress": "En curso", "issResolved": "Resuelto", "issFixed": "Solución"});
  Object.assign(TRANSLATIONS.tl, {"navGuide": "Gabay", "issTitle": "Mga isyu", "issMine": "Akin", "issAll": "Buong bukid", "issOpenN": "{n} bukas", "issNone": "Walang bukas na isyu", "issNoneMine": "Wala ka pang naipadalang report.", "issOpen": "Bukas", "issProgress": "Inaayos", "issResolved": "Naayos na", "issFixed": "Ginawa"});
  Object.assign(TRANSLATIONS.id, {"navGuide": "Panduan", "issTitle": "Masalah", "issMine": "Milik saya", "issAll": "Seluruh kandang", "issOpenN": "{n} terbuka", "issNone": "Tidak ada masalah terbuka", "issNoneMine": "Anda belum mengirim laporan.", "issOpen": "Terbuka", "issProgress": "Dikerjakan", "issResolved": "Selesai", "issFixed": "Perbaikan"});
  Object.assign(TRANSLATIONS.en, {"foK": "Today · before the catch", "foTitle": "Turn the feed off · {s}", "foSay": "Caught tonight for the {d} kill sheet, so the feed comes off this morning. Tell your manager when it's off.", "foDone": "Feed is off · {s}", "foBy": "by {by}", "foTom": "Feed off tomorrow morning · {s}", "foTomSub": "Kill sheet {d}", "foShed": "Shed", "foSheds": "Sheds", "foBirds": "birds"});
  Object.assign(TRANSLATIONS.es, {"foK": "Hoy · antes de la carga", "foTitle": "Apagar el alimento · {s}", "foSay": "Se cargan esta noche para la hoja de faena del {d}, así que el alimento se retira esta mañana. Avisa al encargado cuando esté apagado.", "foDone": "Alimento apagado · {s}", "foBy": "por {by}", "foTom": "Apagar el alimento mañana temprano · {s}", "foTomSub": "Hoja de faena {d}", "foShed": "Galpón", "foSheds": "Galpones", "foBirds": "aves"});
  Object.assign(TRANSLATIONS.tl, {"foK": "Ngayon · bago ang hulihan", "foTitle": "Patayin ang pakain · {s}", "foSay": "Huhulihin mamayang gabi para sa kill sheet ng {d}, kaya aalisin ang pakain ngayong umaga. Sabihan ang manager kapag patay na.", "foDone": "Patay na ang pakain · {s}", "foBy": "ni {by}", "foTom": "Patayin ang pakain bukas ng umaga · {s}", "foTomSub": "Kill sheet {d}", "foShed": "Kulungan", "foSheds": "Mga kulungan", "foBirds": "manok"});
  Object.assign(TRANSLATIONS.id, {"foK": "Hari ini · sebelum penangkapan", "foTitle": "Matikan pakan · {s}", "foSay": "Ditangkap malam ini untuk kill sheet {d}, jadi pakan dimatikan pagi ini. Beri tahu manajer jika sudah mati.", "foDone": "Pakan sudah mati · {s}", "foBy": "oleh {by}", "foTom": "Matikan pakan besok pagi · {s}", "foTomSub": "Kill sheet {d}", "foShed": "Kandang", "foSheds": "Kandang", "foBirds": "ekor"});
  function t(key){
    const lang = settings.lang || 'en';
    return (TRANSLATIONS[lang] && TRANSLATIONS[lang][key]) || TRANSLATIONS.en[key] || key;
  }
  const BATCH_PALETTE = ['#0F8A75','#3E7CB1','#7C6FA0','#2E8B8B','#B08D57','#5B7F3B','#3F5E8C','#A65B8C','#5C8A72','#6B4226'];
  const DEFAULT_EVENT_COLOR = '#6E55D3';   // audits: one purple (no custom colours)
  // The Cluckwise sync server (js/config.js): the farm's tasks, reports and photos
  const WORKER_URL = CW_CONFIG.SYNC_URL;
  const PHOTO_WORKER_URL = CW_CONFIG.SYNC_URL;
  const REPORT_CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I L O 0 1

  let tasks = [], history = [], batches = [], events = [], reports = [];
  let settings = Object.assign({}, DEFAULT_SETTINGS);
  let agendaFilter = 'today';
  // phone notifications (see the Phone notifications section further down)
  let agendaDate = null;   // day shown by the Today/Day tab (null = today)
  let ghPath=null, ghFarmName=null, ghSha=null;

  const $ = (sel)=> document.querySelector(sel);

  // dateKey, escapeHtml, fmt12: shared, in ../js/core.js
  function toDateObj(key){ const [y,m,d]=key.split('-').map(Number); return new Date(y,m-1,d); }
  function formatShort(key){ if(!key) return 'Backlog'; return toDateObj(key).toLocaleDateString(undefined,{month:'short',day:'numeric'}); }
  function formatFull(key){ return toDateObj(key).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}); }
  function formatFullWithWeekday(key){ return toDateObj(key).toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',year:'numeric'}); }
  function addDaysStr(key,days){ const dt=toDateObj(key); dt.setDate(dt.getDate()+days); return dateKey(dt); }
  function colorForBatchNumber(number){
    const b=batches.find(x=>x.number===number);
    if(!b) return '#8A7A5C';
    // Same rule as the main app: orange while running, grey once ended; while two overlap, the newer (starting) is blue
    const today=dateKey(new Date());
    if(b.end && b.end < today) return '#9AA3A8';
    const soon=addDaysStr(today,60);
    const live=batches.filter(x=>x.start&&x.end&&x.end>=today&&x.start<=soon).sort((x,y)=>x.start.localeCompare(y.start)||String(x.number).localeCompare(String(y.number)));
    return (live.length>1&&live[live.length-1].number===b.number)?'#5B8DEF':'#F0A21A';
  }
  function renderIconInto(el, icon){
    if(icon && /^https?:\/\//.test(icon)){ el.innerHTML=''; const img=document.createElement('img'); img.src=icon; img.alt=''; el.appendChild(img); }
    else el.textContent = icon || '📋';
  }
  // Task icons: line icons picked from the task's name, so every card reads as
  // one set. Icons from Lucide (https://lucide.dev), ISC License,
  // Copyright (c) Lucide Contributors. A custom image icon (URL) is kept as-is.
  const TASK_ICONS = {
    'bird':'<path d="M16 7h.01"/><path d="M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20"/><path d="m20 7 2 .5-2 .5"/><path d="M10 18v3"/><path d="M14 17.75V21"/><path d="M7 18a6 6 0 0 0 3.84-10.61"/>',
    'bug':'<path d="M12 20v-9"/><path d="M14 7a4 4 0 0 1 4 4v3a6 6 0 0 1-12 0v-3a4 4 0 0 1 4-4z"/><path d="M14.12 3.88 16 2"/><path d="M21 21a4 4 0 0 0-3.81-4"/><path d="M21 5a4 4 0 0 1-3.55 3.97"/><path d="M22 13h-4"/><path d="M3 21a4 4 0 0 1 3.81-4"/><path d="M3 5a4 4 0 0 0 3.55 3.97"/><path d="M6 13H2"/><path d="m8 2 1.88 1.88"/><path d="M9 7.13V6a3 3 0 1 1 6 0v1.13"/>',
    'circle-check-big':'<path d="M21.801 10A10 10 0 1 1 17 3.335"/><path d="m9 11 3 3L22 4"/>',
    'clipboard-check':'<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    'clipboard-list':'<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
    'droplet':'<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
    'droplets':'<path d="M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z"/><path d="M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97"/>',
    'egg':'<path d="M12 2C8 2 4 8 4 14a8 8 0 0 0 16 0c0-6-4-12-8-12"/>',
    'fan':'<path d="M10.827 16.379a6.082 6.082 0 0 1-8.618-7.002l5.412 1.45a6.082 6.082 0 0 1 7.002-8.618l-1.45 5.412a6.082 6.082 0 0 1 8.618 7.002l-5.412-1.45a6.082 6.082 0 0 1-7.002 8.618l1.45-5.412Z"/><path d="M12 12v.01"/>',
    'fence':'<path d="M4 3 2 5v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z"/><path d="M6 8h4"/><path d="M6 18h4"/><path d="m12 3-2 2v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z"/><path d="M14 8h4"/><path d="M14 18h4"/><path d="m20 3-2 2v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z"/>',
    'flame':'<path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/>',
    'hammer':'<path d="m15 12-9.373 9.373a1 1 0 0 1-3.001-3L12 9"/><path d="m18 15 4-4"/><path d="m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172v-.344a2 2 0 0 0-.586-1.414l-1.657-1.657A6 6 0 0 0 12.516 3H9l1.243 1.243A6 6 0 0 1 12 8.485V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5"/>',
    'heart-pulse':'<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/><path d="M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>',
    'lightbulb':'<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
    'notebook-pen':'<path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"/>',
    'package':'<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/>',
    'paintbrush':'<path d="m14.622 17.897-10.68-2.913"/><path d="M18.376 2.622a1 1 0 1 1 3.002 3.002L17.36 9.643a.5.5 0 0 0 0 .707l.944.944a2.41 2.41 0 0 1 0 3.408l-.944.944a.5.5 0 0 1-.707 0L8.354 7.348a.5.5 0 0 1 0-.707l.944-.944a2.41 2.41 0 0 1 3.408 0l.944.944a.5.5 0 0 0 .707 0z"/><path d="M9 8c-1.804 2.71-3.97 3.46-6.583 3.948a.507.507 0 0 0-.302.819l7.32 8.883a1 1 0 0 0 1.185.204C12.735 20.405 16 16.792 16 15"/>',
    'pill':'<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>',
    'rat':'<path d="M13 22H4a2 2 0 0 1 0-4h12"/><path d="M13.236 18a3 3 0 0 0-2.2-5"/><path d="M16 9h.01"/><path d="M16.82 3.94a3 3 0 1 1 3.237 4.868l1.815 2.587a1.5 1.5 0 0 1-1.5 2.1l-2.872-.453a3 3 0 0 0-3.5 3"/><path d="M17 4.988a3 3 0 1 0-5.2 2.052A7 7 0 0 0 4 14.015 4 4 0 0 0 8 18"/>',
    'scale':'<path d="M12 3v18"/><path d="m19 8 3 8a5 5 0 0 1-6 0zV7"/><path d="M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1"/><path d="m5 8 3 8a5 5 0 0 1-6 0zV7"/><path d="M7 21h10"/>',
    'scissors':'<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>',
    'shovel':'<path d="M21.56 4.56a1.5 1.5 0 0 1 0 2.122l-.47.47a3 3 0 0 1-4.212-.03 3 3 0 0 1 0-4.243l.44-.44a1.5 1.5 0 0 1 2.121 0z"/><path d="M3 22a1 1 0 0 1-1-1v-3.586a1 1 0 0 1 .293-.707l3.355-3.355a1.205 1.205 0 0 1 1.704 0l3.296 3.296a1.205 1.205 0 0 1 0 1.704l-3.355 3.355a1 1 0 0 1-.707.293z"/><path d="m9 15 7.879-7.878"/>',
    'skull':'<path d="m12.5 17-.5-1-.5 1h1z"/><path d="M15 22a1 1 0 0 0 1-1v-1a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20v1a1 1 0 0 0 1 1z"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="12" r="1"/>',
    'spray-can':'<path d="M3 3h.01"/><path d="M7 5h.01"/><path d="M11 7h.01"/><path d="M3 7h.01"/><path d="M7 9h.01"/><path d="M3 11h.01"/><rect width="4" height="4" x="15" y="5"/><path d="m19 9 2 2v10c0 .6-.4 1-1 1h-6c-.6 0-1-.4-1-1V11l2-2"/><path d="m13 14 8-2"/><path d="m13 19 8-2"/>',
    'sprout':'<path d="M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3"/><path d="M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4"/><path d="M5 21h14"/>',
    'syringe':'<path d="m18 2 4 4"/><path d="m17 7 3-3"/><path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5"/><path d="m9 11 4 4"/><path d="m5 19-3 3"/><path d="m14 4 6 6"/>',
    'thermometer':'<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/>',
    'tractor':'<path d="m10 11 11 .9a1 1 0 0 1 .8 1.1l-.665 4.158a1 1 0 0 1-.988.842H20"/><path d="M16 18h-5"/><path d="M18 5a1 1 0 0 0-1 1v5.573"/><path d="M3 4h8.129a1 1 0 0 1 .99.863L13 11.246"/><path d="M4 11V4"/><path d="M7 15h.01"/><path d="M8 10.1V4"/><circle cx="18" cy="18" r="2"/><circle cx="7" cy="15" r="5"/>',
    'trash-2':'<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    'truck':'<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
    'warehouse':'<path d="M18 21V10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1v11"/><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 1.132-1.803l7.95-3.974a2 2 0 0 1 1.837 0l7.948 3.974A2 2 0 0 1 22 8z"/><path d="M6 13h12"/><path d="M6 17h12"/>',
    'wheat':'<path d="M2 22 16 8"/><path d="M3.47 12.53 5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M7.47 8.53 9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M11.47 4.53 13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z"/><path d="M20 2h2v2a4 4 0 0 1-4 4h-2V6a4 4 0 0 1 4-4Z"/><path d="M11.47 17.47 13 19l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L5 19l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z"/><path d="M15.47 13.47 17 15l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L9 15l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z"/><path d="M19.47 9.47 21 11l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L13 11l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z"/>',
    'wrench':'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z"/>',
    'zap':'<path d="M15.914 4a1.5 1.5 0 00-2.474-1.561l-9 9A1.5 1.5 0 005.5 14h4.002a.5.5 0 01.471.666L8.086 20a1.5 1.5 0 002.475 1.56l9-9A1.5 1.5 0 0018.5 10h-3.997a.5.5 0 01-.472-.667z"/>'
  };
  const TASK_ICON_RULES = [
    [/vaccin|inject|syringe|jab/i, 'syringe', 'red'],
    [/medic|treatment|antibiotic|vitamin|\bpills?\b|\bdose/i, 'pill', 'red'],
    [/\begg/i, 'egg', 'amber'],
    [/\brats?\b|ratbait|rodent|mouse|mice|bait/i, 'rat', 'red'],
    [/pest|insect|\bfly\b|flies|beetle|bug|spider/i, 'bug', 'red'],
    [/grass|\bmow|\bhoe\b|weed|garden|landscap|\bplants?\b|\btrees?\b|prune/i, 'sprout', 'green'],
    [/clean|wash|disinfect|sanitiz|scrub|spray/i, 'spray-can', 'blue'],
    [/foot ?bath|water|drink|nipple|flush|pipe|tank|cool ?pad|coolpad|mist|fogger/i, 'droplets', 'blue'],
    [/\bfan|ventilat|tunnel|inlet|\bair\b/i, 'fan', 'blue'],
    [/\btemp|thermo|brood/i, 'thermometer', 'red'],
    [/\bgas\b|burner|heater|flame/i, 'flame', 'amber'],
    [/weigh|weight|\bscale/i, 'scale', 'amber'],
    [/chick|bird|broiler|chicken|flock|catch|placement/i, 'bird', 'amber'],
    [/feed|auger|silo|grain|hopper/i, 'wheat', 'amber'],
    [/litter|sweep|shovel|manure|\bdig/i, 'shovel', 'amber'],
    [/waste|rubbish|trash|garbage|\bbin\b|dispos/i, 'trash-2', 'muted'],
    [/light|lamp|bulb/i, 'lightbulb', 'amber'],
    [/electric|generator|power|battery|motor|wiring/i, 'zap', 'amber'],
    [/tractor/i, 'tractor', 'green'],
    [/truck|deliver|pick ?up|transport|collect|haul/i, 'truck', 'muted'],
    [/fence|gate|range/i, 'fence', 'green'],
    [/paint/i, 'paintbrush', 'muted'],
    [/r&m|repair|\bfix|replace|patch|install|weld|snip|\bcover|\bholes?\b|maint/i, 'wrench', 'muted'],
    [/order|stock|supply|supplies|package|parcel/i, 'package', 'muted'],
    [/shed|house|building|warehouse|store ?room/i, 'warehouse', 'muted'],
    [/mortality|cull|record|\blog\b|note|report|count|tally/i, 'notebook-pen', 'muted'],
    [/check|inspect|audit|test|verify|monitor/i, 'clipboard-check', 'muted']
  ];
  const TASK_ICON_TONES = ['tone-green', 'tone-red', 'tone-blue', 'tone-amber', 'tone-muted'];
  function taskIconFor(name){ return TASK_ICON_RULES.find(r=> r[0].test(name || '')) || [null, 'circle-check-big', 'muted']; }
  function taskIconSvg(key){ return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TASK_ICONS[key]}</svg>`; }
  function renderTaskIcon(el, name, icon){
    if(!el) return;
    el.classList.remove('sb-ic', ...TASK_ICON_TONES);
    if(icon && /^https?:\/\//.test(icon)){ renderIconInto(el, icon); return; }
    const r = taskIconFor(name);
    el.innerHTML = taskIconSvg(r[1]);
    el.classList.add('sb-ic', 'tone-' + r[2]);
  }
  function showToast(msg,isError){
    let tEl=$('#toast'); if(!tEl){ tEl=document.createElement('div'); tEl.id='toast'; tEl.className='toast'; document.body.appendChild(tEl); }
    tEl.textContent=msg; tEl.classList.toggle('error',!!isError); tEl.classList.add('show');
    clearTimeout(showToast._t); showToast._t=setTimeout(()=>tEl.classList.remove('show'),2600);
  }

  // ---------- Weather (Open-Meteo; location comes from the manager's settings) ----------
  const WX_ICONS = { clear:'☀️', mostlyClear:'🌤️', partlyCloudy:'⛅', overcast:'☁️', fog:'🌫️', drizzle:'🌦️', rain:'🌧️', heavyRain:'🌧️', freezingRain:'🧊', snow:'🌨️', showers:'🌦️', thunderstorm:'⛈️' };
  function wxKindForCode(code){
    if(code === 0) return 'clear';
    if(code === 1) return 'mostlyClear';
    if(code === 2) return 'partlyCloudy';
    if(code === 3) return 'overcast';
    if(code === 45 || code === 48) return 'fog';
    if(code >= 51 && code <= 55) return 'drizzle';
    if(code === 56 || code === 57 || code === 66 || code === 67) return 'freezingRain';
    if(code === 61 || code === 63) return 'rain';
    if(code === 65) return 'heavyRain';
    if((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
    if(code >= 80 && code <= 82) return 'showers';
    if(code >= 95) return 'thunderstorm';
    return 'overcast';
  }
  function wxIconLabel(code, isDay){
    const kind = wxKindForCode(code);
    const icon = (isDay === 0 && (kind === 'clear' || kind === 'mostlyClear')) ? '🌙' : WX_ICONS[kind];
    return [icon, t('wx_' + kind)];
  }
  const APP_VERSION = '1.4.0';
  const WX_TTL = 30 * 60 * 1000;
  let weatherData = null;
  let weatherFetchInFlight = false;
  let weatherLastError = null;
  function renderWeatherStatusNote(){
    const el = $('#weatherStatusNote');
    if(!el) return;
    const l = syncedDisplay.weatherLocation;
    if(syncedDisplay.showWeather === false){ el.textContent = ''; return; }
    if(!(l && isFinite(l.lat))){ el.textContent = t('wxWaiting'); return; }
    el.textContent = weatherLastError && !weatherData ? t('wxErr') : t('wxOk').replace('{place}', '📍 ' + l.name);
  }
  function weatherEnabled(){ const l = syncedDisplay.weatherLocation; return syncedDisplay.showWeather !== false && !!(l && isFinite(l.lat)); }
  function wxKey(){
    const l = syncedDisplay.weatherLocation;
    if(!l) return null;
    return `v2:${(+l.lat).toFixed(3)},${(+l.lon).toFixed(3)},${syncedDisplay.weatherUnit === 'fahrenheit' ? 'F' : 'C'}`;
  }
  function loadWeatherCache(){
    try{ const c = JSON.parse(CWStore.getItem('crew-weather-cache') || 'null'); if(c && c.key === wxKey()) weatherData = c; }catch(e){}
  }
  async function refreshWeather(force){
    const key = wxKey();
    if(!weatherEnabled() || !key){ renderHeroWeather(); return; }
    if(!weatherData || weatherData.key !== key){ weatherData = null; loadWeatherCache(); if(weatherData) renderAll(); }
    if(!force && weatherData && Date.now() - weatherData.fetchedAt < WX_TTL) return;
    if(weatherFetchInFlight || !navigator.onLine) return;
    weatherFetchInFlight = true;
    try{
      const l = syncedDisplay.weatherLocation;
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(l.lat)}&longitude=${encodeURIComponent(l.lon)}`
        + `&current=temperature_2m,weather_code,is_day,relative_humidity_2m`
        + `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,relative_humidity_2m_mean`
        + `&timezone=auto&past_days=7&forecast_days=16&temperature_unit=${syncedDisplay.weatherUnit === 'fahrenheit' ? 'fahrenheit' : 'celsius'}`
        + `&wind_speed_unit=${syncedDisplay.weatherUnit === 'fahrenheit' ? 'mph' : 'kmh'}`
        + `&cb=${Math.floor(Date.now() / WX_TTL)}`;
      const res = await fetch(url, { cache:'no-store' });
      if(!res.ok) throw new Error('Weather ' + res.status);
      const j = await res.json();
      const days = {};
      const d = j.daily || {};
      (d.time || []).forEach((dk, i)=>{ days[dk] = {
        max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], code: d.weather_code[i],
        rain: d.precipitation_probability_max ? d.precipitation_probability_max[i] : null,
        wind: d.wind_speed_10m_max ? d.wind_speed_10m_max[i] : null,
        hum: d.relative_humidity_2m_mean ? d.relative_humidity_2m_mean[i] : null
      }; });
      const cur = j.current || null;
      weatherData = {
        key, fetchedAt: Date.now(),
        today: cur && cur.time ? String(cur.time).slice(0, 10) : null,
        current: cur ? { temp: cur.temperature_2m, code: cur.weather_code, isDay: cur.is_day, hum: cur.relative_humidity_2m } : null,
        days
      };
      try{ CWStore.setItem('crew-weather-cache', JSON.stringify(weatherData)); }catch(e){}
      weatherLastError = null;
      renderAll();
    }catch(e){ console.warn('Weather unavailable', e); weatherLastError = (e && e.message) || 'error'; }
    finally{ weatherFetchInFlight = false; renderWeatherStatusNote(); }
  }
  function wxForDate(key){
    if(!weatherEnabled() || !weatherData || weatherData.key !== wxKey()) return null;
    const d = weatherData.days[key];
    if(!d) return null;
    const isToday = key === dateKey(new Date()) && weatherData.current && (!weatherData.today || weatherData.today === key);
    return Object.assign({}, d, { current: isToday ? weatherData.current : null });
  }
  function wxT(v){ return (v == null || isNaN(v)) ? '–' : Math.round(v) + '°'; }
  function wxTone(code){
    const k = wxKindForCode(code);
    if(k === 'clear' || k === 'mostlyClear') return 'sun';
    if(k === 'partlyCloudy') return 'partly';
    if(k === 'overcast' || k === 'fog') return 'cloud';
    if(k === 'snow') return 'snow';
    if(k === 'thunderstorm') return 'storm';
    return 'rain';
  }
  function renderHeroWeather(){
    const chips = $('#dcChips');
    if(!chips) return;
    chips.querySelectorAll('.dc-wx, .dc-warn').forEach(el=> el.remove());
    const key = agendaDayKey();
    const w = wxForDate(key);
    if(!w){ const nb0 = $('#wxNowBtn'); if(nb0) nb0.hidden = true; $('#dayCard').classList.remove('has-now'); chips.style.display = chips.children.length ? 'flex' : 'none'; return; }
    const F = syncedDisplay.weatherUnit === 'fahrenheit';
    const [icon, label] = w.current ? wxIconLabel(w.current.code, w.current.isDay) : wxIconLabel(w.code);
    const kind = wxKindForCode(w.code);
    const wet = (w.rain != null && w.rain >= 60) || ['rain','heavyRain','showers','thunderstorm','drizzle','freezingRain'].includes(kind);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dc-chip dc-wx' + (wet ? ' wet' : '');
    let text = w.current
      ? `${icon} ${wxT(w.current.temp)} · ${t('wxHigh')} ${wxT(w.max)} ${t('wxLow')} ${wxT(w.min)}`
      : `${icon} ${wxT(w.max)} / ${wxT(w.min)}`;
    if(w.rain != null) text += ` · 💧 ${Math.round(w.rain)}%`;
    const hum = w.current && w.current.hum != null ? w.current.hum : w.hum;
    if(hum != null) text += ` · RH ${Math.round(hum)}%`;
    btn.textContent = text;
    const chev = document.createElement('span'); chev.className = 'dc-chev'; chev.textContent = '›';
    btn.appendChild(chev);
    btn.title = `${label} · ${t('wxHigh')} ${wxT(w.max)} · ${t('wxLow')} ${wxT(w.min)}`
      + (w.wind != null ? ` · 💨 ${Math.round(w.wind)} ${F ? 'mph' : 'km/h'}` : '')
      + (hum != null ? ` · RH ${Math.round(hum)}%` : '') + ` — ${t('hrTap')}`;
    btn.setAttribute('aria-label', btn.title);
    btn.addEventListener('click', (e)=>{ e.stopPropagation(); openWeatherDetail(key); });
    // Round "now" button in the header (the old bar is no longer shown)
    const nb = $('#wxNowBtn');
    if(nb){
      const isNow = !!w.current && key === dateKey(new Date());
      nb.hidden = false;
      nb.className = 'wx-now-btn wx-tone-' + wxTone(w.current ? w.current.code : w.code);
      $('#dayCard').classList.add('has-now');
      nb.querySelector('.wnb-ic').textContent = icon;
      nb.querySelector('.wnb-t').textContent = isNow ? wxT(w.current.temp) : wxT(w.max);
      nb.querySelector('.wnb-l').textContent = isNow ? t('wxNow') : t('wxHigh');
      nb.title = (isNow ? `${t('wxNow')}: ${label} · ${wxT(w.current.temp)}` : `${label} · ${t('wxHigh')} ${wxT(w.max)} · ${t('wxLow')} ${wxT(w.min)}`) + (hum != null ? ` · RH ${Math.round(hum)}%` : '');
      nb.setAttribute('aria-label', nb.title + ' — ' + t('hrTap'));
      nb.onclick = (e)=>{ e.stopPropagation(); openWeatherDetail(key); };
    }
    const warn = [];
    if(w.max != null && w.max >= (F ? 95 : 35)) warn.push(['heat', '🔥 ' + t('wxHeat')]);
    if(w.min != null && w.min <= (F ? 36 : 2)) warn.push(['frost', '🥶 ' + t('wxFrost')]);
    if(kind === 'thunderstorm') warn.push(['storm', '⛈️ ' + t('wxStorm')]);
    else if(w.rain != null && w.rain >= 60) warn.push(['rain', '☔ ' + t('wxRainLikely')]);
    if(w.wind != null && w.wind >= (F ? 25 : 40)) warn.push(['wind', '💨 ' + t('wxWindy')]);
    warn.forEach(([k, txt])=>{
      const c = document.createElement('span');
      c.className = 'dc-chip dc-warn dc-warn-' + k;
      c.textContent = txt;
      chips.appendChild(c);
    });
    chips.style.display = 'flex';
  }

  function buildDateWxChip(key){
    const w = wxForDate(key);
    if(!w) return null;
    const [icon] = w.current ? wxIconLabel(w.current.code, w.current.isDay) : wxIconLabel(w.code);
    const [, label] = wxIconLabel(w.code);
    const el = document.createElement('span');
    el.className = 'wx-date';
    el.title = `${label} · ${t('wxHigh')} ${wxT(w.max)} · ${t('wxLow')} ${wxT(w.min)}`;
    const ic = document.createElement('span'); ic.textContent = icon;
    const hi = document.createElement('span'); hi.textContent = wxT(w.max);
    const lo = document.createElement('span'); lo.className = 'wx-lo'; lo.textContent = '/' + wxT(w.min);
    hi.appendChild(lo);
    el.append(ic, hi);
    el.title += ' — ' + t('hrTap');
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.addEventListener('click', (e)=>{ e.stopPropagation(); openWeatherDetail(key); });
    return el;
  }

  // ---------- Hourly forecast sheet ----------
  const WX_HOURLY_TTL = 30 * 60 * 1000;
  const wxHourlyCache = new Map();
  let wxDetailKey = null;
  const tf = (key, vars)=> Object.keys(vars || {}).reduce((str, k)=> str.split('{' + k + '}').join(vars[k]), t(key));
  function windUnit(){ return syncedDisplay.weatherUnit === 'fahrenheit' ? 'mph' : 'km/h'; }
  // 12-hour clock, same style on every phone: "3 PM"
  function hourLabel(h){ const hh = h % 12 || 12; return `${hh} ${h < 12 ? 'AM' : 'PM'}`; }
  function isRainHour(x){ return (x.prob != null && x.prob >= 50) || (x.precip != null && x.precip >= 0.2); }
  async function fetchHourly(dk){
    const ck = `${wxKey()}|${dk}`;
    const hit = wxHourlyCache.get(ck);
    if(hit && Date.now() - hit.fetchedAt < WX_HOURLY_TTL) return hit.hours;
    const l = syncedDisplay.weatherLocation;
    const F = syncedDisplay.weatherUnit === 'fahrenheit';
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(l.lat)}&longitude=${encodeURIComponent(l.lon)}`
      + `&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,is_day,relative_humidity_2m`
      + `&timezone=auto&start_date=${dk}&end_date=${dk}`
      + `&temperature_unit=${F ? 'fahrenheit' : 'celsius'}&wind_speed_unit=${F ? 'mph' : 'kmh'}`
      + `&cb=${Math.floor(Date.now() / WX_HOURLY_TTL)}`;
    const res = await fetch(url, { cache:'no-store' });
    if(!res.ok) throw new Error('Hourly ' + res.status);
    const j = await res.json();
    const h = j.hourly || {};
    const hours = (h.time || []).map((tm, i)=>({
      hour: parseInt(String(tm).slice(11, 13), 10),
      temp: h.temperature_2m ? h.temperature_2m[i] : null,
      prob: h.precipitation_probability ? h.precipitation_probability[i] : null,
      precip: h.precipitation ? h.precipitation[i] : null,
      code: h.weather_code ? h.weather_code[i] : null,
      wind: h.wind_speed_10m ? h.wind_speed_10m[i] : null,
      hum: h.relative_humidity_2m ? h.relative_humidity_2m[i] : null,
      isDay: h.is_day ? h.is_day[i] : 1
    }));
    wxHourlyCache.set(ck, { fetchedAt: Date.now(), hours });
    return hours;
  }
  function hourlyHighlights(hours){
    const out = [];
    const valid = hours.filter(x=> x.temp != null);
    if(valid.length){
      const hot = valid.reduce((a, b)=> b.temp > a.temp ? b : a);
      const cold = valid.reduce((a, b)=> b.temp < a.temp ? b : a);
      out.push({ kind:'hot', icon:'🌡️', html: tf('hrHottest', { t: wxT(hot.temp), h: hourLabel(hot.hour) }), hour: hot.hour });
      out.push({ kind:'cold', icon:'🌙', html: tf('hrCoolest', { t: wxT(cold.temp), h: hourLabel(cold.hour) }), hour: cold.hour });
    }
    const windows = []; let cur = null;
    hours.forEach(x=>{
      if(isRainHour(x)){
        if(!cur){ cur = { start:x.hour, end:x.hour, peak:x.prob || 0, mm:x.precip || 0 }; windows.push(cur); }
        else { cur.end = x.hour; cur.peak = Math.max(cur.peak, x.prob || 0); cur.mm += (x.precip || 0); }
      } else cur = null;
    });
    if(windows.length){
      const w0 = windows[0];
      let html = tf('hrRain', { s: hourLabel(w0.start), e: w0.end + 1 >= 24 ? t('hrMidnight') : hourLabel(w0.end + 1) });
      const extra = [];
      if(w0.peak) extra.push(tf('hrUpTo', { p: Math.round(w0.peak) }));
      if(w0.mm >= 0.1) extra.push(w0.mm.toFixed(1) + ' mm');
      if(extra.length) html += ` (${extra.join(', ')})`;
      if(windows.length > 1) html += ' · ' + tf('hrAgain', { h: hourLabel(windows[1].start) });
      out.push({ kind:'rain', icon:'🌧️', html, hour: w0.start });
    } else {
      const wp = hours.filter(x=> x.prob != null);
      const mx = wp.length ? wp.reduce((a, b)=> b.prob > a.prob ? b : a) : null;
      if(mx && mx.prob >= 20) out.push({ kind:'rain-low', icon:'🌦️', html: tf('hrSmall', { p: Math.round(mx.prob), h: hourLabel(mx.hour) }), hour: mx.hour });
      else out.push({ kind:'dry', icon:'☀️', html: t('hrDry'), hour: null });
    }
    const ww = hours.filter(x=> x.wind != null);
    if(ww.length){
      const wd = ww.reduce((a, b)=> b.wind > a.wind ? b : a);
      out.push({ kind:'wind', icon:'💨', html: tf('hrWindiest', { w: `${Math.round(wd.wind)} ${windUnit()}`, h: hourLabel(wd.hour) }), hour: wd.hour });
    }
    return out;
  }
  function buildHourlyChart(hours, isToday){
    const W = 520, H = 200, L = 40, R = 12, T = 26, B = 30;
    const pw = W - L - R, ph = H - T - B;
    const temps = hours.map(x=> x.temp).filter(v=> v != null);
    if(!temps.length) return '';
    let tMin = Math.min(...temps), tMax = Math.max(...temps);
    if(tMax - tMin < 4){ tMax += 2; tMin -= 2; }
    const pad = (tMax - tMin) * 0.12; tMin -= pad; tMax += pad;
    const n = hours.length;
    const xAt = i => L + (n <= 1 ? pw / 2 : (i / (n - 1)) * pw);
    const yAt = v => T + (1 - (v - tMin) / (tMax - tMin)) * ph;
    const bw = Math.max(4, pw / n - 3);
    let svg = `<svg class="wxh-chart" viewBox="0 0 ${W} ${H}" role="img">`;
    [tMax - pad, (tMin + tMax) / 2, tMin + pad].forEach(v=>{
      const y = yAt(v).toFixed(1);
      svg += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" class="wxh-grid"/><text x="${L - 6}" y="${(+y + 4).toFixed(1)}" text-anchor="end" class="wxh-axis">${Math.round(v)}°</text>`;
    });
    hours.forEach((x, i)=>{
      const p = x.prob != null ? x.prob : (x.precip ? Math.min(100, x.precip * 40) : 0);
      if(p <= 0) return;
      const bh = (p / 100) * ph;
      svg += `<rect x="${(xAt(i) - bw / 2).toFixed(1)}" y="${(T + ph - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="2" class="wxh-bar${isRainHour(x) ? ' strong' : ''}"/>`;
    });
    if(isToday){
      const now = new Date(), nowH = now.getHours() + now.getMinutes() / 60;
      const idx = hours.findIndex(x=> x.hour === Math.floor(nowH));
      if(idx >= 0){
        const nx = (xAt(idx) + (nowH % 1) * (pw / Math.max(1, n - 1))).toFixed(1);
        svg += `<line x1="${nx}" x2="${nx}" y1="${T - 6}" y2="${T + ph}" class="wxh-now"/><text x="${nx}" y="${T - 9}" text-anchor="middle" class="wxh-now-label">${t('wxNow')}</text>`;
      }
    }
    const pts = hours.map((x, i)=> x.temp != null ? `${xAt(i).toFixed(1)},${yAt(x.temp).toFixed(1)}` : null).filter(Boolean);
    svg += `<polyline points="${pts.join(' ')}" class="wxh-line"/>`;
    const valid = hours.map((x, i)=> ({ x, i })).filter(o=> o.x.temp != null);
    const hot = valid.reduce((a, b)=> b.x.temp > a.x.temp ? b : a);
    const cold = valid.reduce((a, b)=> b.x.temp < a.x.temp ? b : a);
    [[hot, 'hot', -10], [cold, 'cold', 20]].forEach(([o, cls, dy])=>{
      const cx = xAt(o.i), cy = yAt(o.x.temp);
      let ly = cy + dy; if(ly > T + ph - 2) ly = cy - 10; if(ly < 12) ly = cy + 20;
      const anchor = o.i <= 1 ? 'start' : (o.i >= n - 2 ? 'end' : 'middle');
      const lx = anchor === 'start' ? cx - 4 : (anchor === 'end' ? cx + 4 : cx);
      svg += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="5" class="wxh-dot ${cls}"/><text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}" class="wxh-dot-label ${cls}">${wxT(o.x.temp)} · ${hourLabel(o.x.hour)}</text>`;
    });
    hours.forEach((x, i)=>{
      if(x.hour % 6 !== 0) return;
      svg += `<text x="${xAt(i).toFixed(1)}" y="${H - 9}" text-anchor="middle" class="wxh-axis">${hourLabel(x.hour)}</text>`;
    });
    return svg + '</svg>';
  }
  // Mouse wheel scrolls a sideways strip. At either end the wheel falls through
  // to the page/panel so normal vertical scrolling still works.
  function enableWheelHScroll(el){
    el.addEventListener('wheel', (e)=>{
      if(el.scrollWidth <= el.clientWidth + 1) return;
      if(Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;          // trackpad sideways swipe: let it be
      const unit = e.deltaMode === 1 ? 32 : (e.deltaMode === 2 ? el.clientWidth : 1);
      const delta = e.deltaY * unit;
      const atStart = el.scrollLeft <= 0 && delta < 0;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 && delta > 0;
      if(atStart || atEnd) return;
      e.preventDefault();
      el.scrollBy({ left: delta, behavior:'instant' });
    }, { passive:false });
  }
  function buildHourlyStrip(hours, isToday, focusHour){
    const strip = document.createElement('div');
    strip.className = 'wxh-strip';
    enableWheelHScroll(strip);
    const valid = hours.filter(x=> x.temp != null);
    const hotHour = valid.length ? valid.reduce((a, b)=> b.temp > a.temp ? b : a).hour : null;
    const nowH = new Date().getHours();
    hours.forEach(x=>{
      const c = document.createElement('div');
      c.className = 'wxh-hour' + (isRainHour(x) ? ' rain' : '') + (x.hour === hotHour ? ' hot' : '') + (isToday && x.hour === nowH ? ' now' : '');
      c.dataset.hour = x.hour;
      const [ic] = x.code != null ? wxIconLabel(x.code, x.isDay) : ['·'];
      const mk = (cls, txt)=>{ const e = document.createElement('span'); e.className = cls; e.textContent = txt; c.appendChild(e); };
      mk('wxh-time', isToday && x.hour === nowH ? t('wxNow') : hourLabel(x.hour));
      mk('wxh-ic', ic);
      mk('wxh-temp', wxT(x.temp));
      mk('wxh-prob', x.prob != null ? `💧${Math.round(x.prob)}%` : (x.precip ? `${x.precip.toFixed(1)}mm` : '—'));
      if(x.hum != null) mk('wxh-hum', `RH ${Math.round(x.hum)}%`);
      strip.appendChild(c);
    });
    requestAnimationFrame(()=>{
      const target = strip.querySelector(`.wxh-hour[data-hour="${focusHour}"]`);
      if(target) strip.scrollLeft = Math.max(0, target.offsetLeft - strip.clientWidth / 2 + target.clientWidth / 2);
    });
    return strip;
  }
  async function openWeatherDetail(key){
    if(!wxForDate(key)) return;
    wxDetailKey = key;
    const isToday = key === dateKey(new Date());
    $('#wxSheetTitle').textContent = (isToday ? t('hrTitleToday') + ' · ' : '') + toDateObj(key).toLocaleDateString(undefined, { weekday:'long', month:'long', day:'numeric' });
    const body = $('#wxSheetBody');
    body.innerHTML = '';
    const loading = document.createElement('div');
    loading.className = 'wxh-loading';
    loading.textContent = t('hrLoading');
    body.appendChild(loading);
    openSheet('#wxSheet');
    try{
      const hours = await fetchHourly(key);
      if(wxDetailKey !== key) return;
      loading.remove();
      const hl = hourlyHighlights(hours);
      const list = document.createElement('div');
      list.className = 'wxh-highlights';
      hl.forEach(item=>{
        const row = document.createElement('div');
        row.className = 'wxh-hl wxh-hl-' + item.kind;
        row.innerHTML = `<span class="wxh-hl-ic"></span><span class="wxh-hl-text">${item.html}</span>`;
        row.querySelector('.wxh-hl-ic').textContent = item.icon;
        list.appendChild(row);
      });
      body.appendChild(list);
      const chart = document.createElement('div');
      chart.className = 'wxh-chart-wrap';
      chart.innerHTML = buildHourlyChart(hours, isToday);
      body.appendChild(chart);
      const rainItem = hl.find(x=> x.kind === 'rain'), hotItem = hl.find(x=> x.kind === 'hot');
      const focus = isToday ? new Date().getHours() : (rainItem ? rainItem.hour : (hotItem ? hotItem.hour : 12));
      body.appendChild(buildHourlyStrip(hours, isToday, focus));
      const loc = document.createElement('div');
      loc.className = 'wxh-loc';
      loc.textContent = `📍 ${syncedDisplay.weatherLocation.name} · Open-Meteo`;
      body.appendChild(loc);
    }catch(e){
      loading.textContent = t('hrError');
      loading.classList.add('wxh-error');
    }
  }

  // ---------- Overdue ----------
  function getOverdueTasks(){
    const todayKey = dateKey(new Date());
    return tasks.filter(t=> t.status!=='done' && t.date && t.date < todayKey).sort((a,b)=>a.date.localeCompare(b.date));
  }
  function renderOverdueList(){
    const overdue = getOverdueTasks();
    $('#overdueIntro').innerHTML = escapeHtml(t('overdueIntro')).replace('{n}', `<strong id="overdueTransferCount">${overdue.length}</strong>`);
    const list = $('#overdueTransferList');
    list.innerHTML = '';
    overdue.forEach(tk=>{
      const wrap = document.createElement('div');
      wrap.style.marginBottom = '10px';
      const label = document.createElement('div');
      label.style.cssText = 'font-size:13px;color:var(--danger);font-weight:700;margin-bottom:5px;';
      label.textContent = formatFullWithWeekday(tk.date);
      wrap.appendChild(label);
      wrap.appendChild(buildReadOnlyTaskCard(tk));
      list.appendChild(wrap);
    });
  }
  function openOverdueModal(){
    renderOverdueList();
    $('#overdueTransferModal').classList.add('open');
    $('#scrim').classList.add('show');
  }
  function updateOverdueBadge(){
    const count = getOverdueTasks().length;
    const badge = $('#overdueBadge');
    if(badge){ badge.textContent = count > 99 ? '99+' : count; badge.classList.toggle('hidden', count===0); }
  }
  let overdueModalShownThisSession = false;
  function checkOverdueOnLoad(){
    updateOverdueBadge();
    if(overdueModalShownThisSession) return;
    if(getOverdueTasks().length===0) return;
    overdueModalShownThisSession = true;
    openOverdueModal();
  }

  // ---------- Settings ----------
  const THEME_CLASSES = ['theme-dark'];
  let syncedDisplay = { theme:'light', batchBadgeStyle:'bottom-left', showIcons:true, showWeather:true, weatherUnit:'celsius', weatherLocation:null };
  function applySettings(){
    document.documentElement.style.setProperty('--task-font-size', FONT_SIZE_MAP[settings.fontSize]||FONT_SIZE_MAP.medium);
    document.body.classList.remove(...THEME_CLASSES);
    if(syncedDisplay.theme && syncedDisplay.theme!=='light') document.body.classList.add('theme-'+syncedDisplay.theme);
    { const tc=document.querySelector('meta[name="theme-color"]'); if(tc) tc.content=getComputedStyle(document.body).getPropertyValue('--surface').trim()||'#FFFFFF'; }
    document.body.classList.toggle('hide-icons', !syncedDisplay.showIcons);
    const fs=$('#setFontSize');
    if(fs) fs.value=settings.fontSize;
    applyLanguage();
  }
  function applyLanguage(){
    const lang=$('#setLanguage');
    if(lang) lang.value = settings.lang || 'en';
    $('#settingsTitle').textContent = t('settings');
    $('#fontSizeLabel').textContent = t('taskTextSize');
    $('#fontSizeSmallOpt').textContent = t('small');
    $('#fontSizeMediumOpt').textContent = t('medium');
    $('#fontSizeLargeOpt').textContent = t('large');
    $('#fontSizeNote').textContent = t('settingsNote');
    $('#languageLabel').textContent = t('language');
    $('#farmConnLabel').textContent = t('farmConnection');
    $('#farmNameNote').textContent = t('farmNameNote');
    $('#connectGithubBtn').textContent = t('connect');
    $('#syncGithubBtn').textContent = t('refreshNow');
    $('#leaveFarmBtn').textContent = t('leaveFarm');
    $('#joinTitle').textContent = t('joinTitle');
    $('#joinSub').textContent = t('joinSub');
    $('#joinFarmLabel').textContent = t('joinFarm');
    $('#joinPwLabel').textContent = t('joinPw');
    $('#joinContinueBtn').textContent = t('joinContinue');
    $('#joinNameLabel').textContent = t('joinName');
    $('#joinNameNote').textContent = t('joinNameNote');
    $('#joinBtn').textContent = t('joinBtn');
    $('#joinBackBtn').textContent = t('joinBack');
    $('#joinSameBtn').textContent = t('joinSame');
    $('#joinDiffBtn').textContent = t('joinDiff');
    $('#githubPathInput').placeholder = t('farmNamePlaceholder');
    $('#upcomingAuditsTitle').textContent = t('upcomingAudits');
    $('#overdueModalTitle').textContent = t('overdueTasks');
    $('#dismissOverdueTransfer').textContent = t('gotIt');
    $('#reportProblemTitle').textContent = t('reportProblem');
    $('#reportFabLabel').textContent = t('report');
    $('#navTodayLbl').textContent = t('today'); $('#navGuideLbl').textContent = t('navGuide');
    $('#issuesTitle').textContent = t('issTitle'); $('#issMineBtn').textContent = t('issMine'); $('#issAllBtn').textContent = t('issAll'); $('#navBatchLbl').textContent = t('navBatch'); $('#navReportLbl').textContent = t('report'); $('#navMenuLbl').textContent = t('navMenu');
    renderTypeGrid();
    $('#notesInput').placeholder = t('notesPh');
    $('#urgLabel').textContent = t('urgLabel'); $('#urgNormalBtn').textContent = t('urgNormal'); $('#urgUrgentBtn').textContent = '🔴 ' + t('urgUrgent');
    $('#otherTypeInput').placeholder = t('otherPh'); $('#otherTypeInput').setAttribute('aria-label', t('otherPh'));
    $('#notesOptional').textContent = t('optional');
    $('#nameInput').placeholder = t('yourName');
    $('#footerText').textContent = t('footer');
    $('#loadErrTitle').textContent = t('loadErrTitle');
    $('#loadErrText').textContent = t('loadErrText');
    $('#retryLoadBtn').textContent = t('tryAgain');
    $('#openSettingsFromErrorBtn').textContent = t('openSettings');
    $('#overdueBtn').title = t('overdueTasks'); $('#overdueBtn').setAttribute('aria-label', t('overdueTasks'));
    $('#settingsBtn').title = t('settings'); $('#settingsBtn').setAttribute('aria-label', t('settings'));
    $('#appVersion').textContent = 'Cluckwise Crew · ' + t('version') + ' ' + APP_VERSION;
    updateSubmitState();
    $('#reportProblemBtn').title = t('report'); $('#reportProblemBtn').setAttribute('aria-label', t('report'));
    $('#photoLabel').textContent = t('photo');
    $('#problemTypeLabel').textContent = t('whatsTheProblem');
    $('#shedLabel').textContent = t('locWhere');
    $('#locShedBtn').textContent = t('locShed');
    $('#locFarmBtn').textContent = t('locFarm');
    $('#shedInput').placeholder = t('shedNumPh');
    $('#placeInput').placeholder = t('placePh');
    renderPlaceChips();
    setReportLocMode(reportLocMode);
    $('#notesLabel').textContent = t('whereInShed');
    $('#nameLabel').textContent = t('yourName');
    $('#submitReportBtn').textContent = t('submitReport');
    $('#photoCaptureText').textContent = t('tapToPhoto');
    $('#photoRetake').textContent = t('retake');
    $('#submitHint').textContent = t('submitHint');
  }
  function loadLocalPrefs(){
    try{ settings = Object.assign({}, DEFAULT_SETTINGS, JSON.parse(CWStore.getItem('crew-prefs')||'{}')); }catch(e){}
  }
  function saveLocalPrefs(){ try{ CWStore.setItem('crew-prefs', JSON.stringify(settings)); }catch(e){} }

  // ---------- GitHub sync ----------
  function sanitizeFarmFileName(name){
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
    return (slug||'farm') + '.json';
  }
  function getFarmSlug(){
    if(!ghFarmName) return 'farm';
    return sanitizeFarmFileName(ghFarmName).replace('.json','');
  }
  function updateGithubStatusUI(){
    const el=$('#githubStatus'); if(!el) return;
    const me = loadMember();
    if(ghPath && me && farmKey(me.farm) === farmKey(ghFarmName)) el.textContent = t('connectedAs').replace('{f}', ghFarmName).replace('{n}', me.name);
    else if(ghPath) el.textContent = `${t('connectedFarm')} "${ghFarmName}"`;
    else el.textContent = t('enterFarmName');
    const lb = $('#leaveFarmBtn'); if(lb) lb.hidden = !me;
    const p=$('#githubPathInput');
    if(p && ghFarmName) p.value=ghFarmName;
  }
  async function initGithub(){
    try{
      ghFarmName = CWStore.getItem('crew-farm') || null;
      ghPath = ghFarmName ? sanitizeFarmFileName(ghFarmName) : null;
    }catch(e){}
    // A phone must have joined this farm (farm name + password + name) before it syncs.
    const me = loadMember();
    if(!me || !ghFarmName || farmKey(me.farm) !== farmKey(ghFarmName)){
      ghPath = null;
      hideLoadingOverlay();
      showJoin(ghFarmName);
      return false;
    }
    updateGithubStatusUI();
    renderSyncStatus();
    if(ghPath){
      loadPendingTicks();
      showLoadingOverlay();
      let ok = false;
      const pullPromise = pullFromGithub(true);
      try{
        ok = await Promise.race([
          pullPromise,
          new Promise(resolve=> setTimeout(()=>resolve(false), 6000))
        ]);
      }catch(e){ ok = false; }
      hideLoadingOverlay();
      if(!ok){
        // No signal (common in the sheds): fall back to the last data this phone saw,
        // so workers can still see and tick their tasks. Ticks queue up and sync later.
        const cached = loadCachedData();
        if(cached){
          applyData(JSON.stringify(cached), true);
          renderSyncStatus();
          offlineNoticeShown = true;
          showToast(t('showingSaved'));
          return true;
        }
        showLoadErrorOverlay();
        // A slow connection can still finish after the 6s timeout — if so, drop the error screen.
        pullPromise.then(lateOk=>{
          if(lateOk && $('#loadErrorOverlay').classList.contains('show')){ hideLoadErrorOverlay(); renderAll(); }
        }).catch(()=>{});
        return false;
      }
      return true;
    } else {
      hideLoadingOverlay();
      showJoin(null);
      return false;
    }
  }
  // ---------- Farm membership ----------
  // Each phone joins a farm once (farm name + password + name). The worker
  // list and a salted hash of the password live in "<farm>-access", beside
  // the farm file; the manager sets/resets the password and removes workers.
  const DEVICE_ID_KEY = 'crew-device-id', MEMBER_KEY = 'crew-member';
  function farmKey(n){ return String(n || '').trim().toLowerCase(); }
  function deviceId(){
    let id = null;
    try{ id = CWStore.getItem(DEVICE_ID_KEY); }catch(e){}
    if(!id){
      id = crypto.randomUUID ? crypto.randomUUID() : 'd-' + Date.now() + '-' + Math.random().toString(16).slice(2);
      try{ CWStore.setItem(DEVICE_ID_KEY, id); }catch(e){}
    }
    return id;
  }
  function loadMember(){ try{ return JSON.parse(CWStore.getItem(MEMBER_KEY) || 'null'); }catch(e){ return null; } }
  function saveMember(m){ try{ if(m) CWStore.setItem(MEMBER_KEY, JSON.stringify(m)); else CWStore.removeItem(MEMBER_KEY); }catch(e){} }
  function deviceLabel(){
    const ua = navigator.userAgent || '';
    const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Device';
    const br = /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
    return br ? `${os} · ${br}` : os;
  }
  function farmFileUrl(name){ return `${WORKER_URL}/?farm=${encodeURIComponent(name)}`; }
  async function fetchFarmFile(name){
    const res = await fetch(farmFileUrl(name), { cache:'no-store' });
    if(res.status === 404) return { data:null, sha:null };
    if(!res.ok) throw new Error('Sync server responded ' + res.status);
    const j = await res.json();
    if(j.notFound) return { data:null, sha:null };
    return { data: j.data || null, sha: j.sha || null };
  }
  // One entry per worker (matched by name), each with the phones they joined from.
  // Also folds older one-entry-per-phone records and same-name duplicates together.
  function memberKey(n){ return String(n || '').trim().replace(/\s+/g, ' ').toLowerCase(); }
  function normAccess(d){
    d = d && typeof d === 'object' ? d : {};
    const byName = new Map();
    (Array.isArray(d.members) ? d.members : []).forEach(m=>{
      if(!m || !memberKey(m.name)) return;
      const devs = Array.isArray(m.devices) ? m.devices : (m.id ? [{ id: m.id, device: m.device || '', joinedAt: m.joinedAt || 0 }] : []);
      const k = memberKey(m.name);
      let p = byName.get(k);
      if(!p){ p = { id: m.id, name: String(m.name).trim().replace(/\s+/g, ' '), joinedAt: m.joinedAt || 0, devices: [] }; byName.set(k, p); }
      else if(m.joinedAt && (!p.joinedAt || m.joinedAt < p.joinedAt)) p.joinedAt = m.joinedAt;
      devs.forEach(dv=>{ if(dv && dv.id && !p.devices.some(x=> x.id === dv.id)) p.devices.push({ id: dv.id, device: dv.device || '', joinedAt: dv.joinedAt || 0 }); });
    });
    return { password: d.password || null, members: [...byName.values()].filter(p=> p.devices.length) };
  }
  async function hashFarmPassword(farm, pw, salt){
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${farmKey(farm)}|${pw}`));
    return [...new Uint8Array(buf)].map(b=> b.toString(16).padStart(2, '0')).join('');
  }
  // Read-modify-write on the access file, retrying if someone else saved at the same moment.
  async function updateAccessFile(farm, mutate, retry){
    retry = retry || 0;
    const cur = await fetchFarmFile(farm + '-access');
    const next = normAccess(JSON.parse(JSON.stringify(cur.data || {})));
    mutate(next);
    const res = await fetch(farmFileUrl(farm + '-access'), { method:'PUT', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ sha: cur.sha, data: next }) });
    if((res.status === 409 || res.status === 422) && retry < 4){ await new Promise(r=> setTimeout(r, 350 * (retry + 1))); return updateAccessFile(farm, mutate, retry + 1); }
    if(!res.ok) throw new Error('Access save failed ' + res.status);
    return next;
  }
  let joinPending = null;
  function setJoinError(step, msg){ const el = $('#joinError' + step); if(el) el.textContent = msg || ''; }
  function showJoin(prefillFarm, alertMsg){
    const ov = $('#joinOverlay');
    $('#joinStep1').hidden = false; $('#joinStep2').hidden = true; $('#joinConfirm').hidden = true;
    setJoinError(1, ''); setJoinError(2, ''); setJoinError(3, '');
    $('#joinFarmInput').value = prefillFarm || '';
    $('#joinPwInput').value = '';
    const al = $('#joinAlert'); al.hidden = !alertMsg; al.textContent = alertMsg || '';
    ov.classList.add('show');
    setTimeout(()=> (prefillFarm ? $('#joinPwInput') : $('#joinFarmInput')).focus(), 80);
  }
  function hideJoin(){ $('#joinOverlay').classList.remove('show'); }
  async function joinStep1(){
    const farm = $('#joinFarmInput').value.trim().replace(/\s+/g, ' ');
    const pw = $('#joinPwInput').value;
    setJoinError(1, '');
    if(!farm){ setJoinError(1, t('joinNeedFarm')); $('#joinFarmInput').focus(); return; }
    const btn = $('#joinContinueBtn'); btn.disabled = true; btn.textContent = t('joinChecking');
    try{
      // The crew password is checked by the sync server when joining.
      const fk = window.FarmKey ? await FarmKey.info(farm) : null;
      if(fk && fk.setup && fk.crew === false){ setJoinError(1, t('joinNoCrew')); return; }
      if(fk && fk.setup){
        if(!pw){ setJoinError(1, t('joinNeedPw')); $('#joinPwInput').focus(); return; }
        joinPending = { farm, pw, fk: true };
        $('#joinFarmOk').textContent = t('joinFarmOk').replace('{f}', farm);
        $('#joinStep1').hidden = true; $('#joinStep2').hidden = false;
        const prev = loadMember();
        $('#joinNameInput').value = (prev && prev.name) || ($('#nameInput') && $('#nameInput').value) || '';
        setTimeout(()=> $('#joinNameInput').focus(), 60);
        return;
      }
      // Every Cluckwise farm has a crew password: no answer = no signal; not set up = no farm with that name
      setJoinError(1, t(fk ? 'joinNotFound' : 'joinOffline'));
    }catch(e){
      console.warn('Join check failed', e);
      setJoinError(1, t('joinOffline'));
    }finally{
      btn.disabled = false; btn.textContent = t('joinContinue');
    }
  }
  async function joinStep2(){
    if(!joinPending) return;
    const name = $('#joinNameInput').value.trim().replace(/\s+/g, ' ');
    setJoinError(2, '');
    if(!name){ setJoinError(2, t('joinNeedName')); $('#joinNameInput').focus(); return; }
    const key = memberKey(name);
    if(joinPending.takenKeys && joinPending.takenKeys.has(key)){ setJoinError(2, t('joinNameTaken').replace('{n}', name)); $('#joinNameInput').focus(); return; }
    const btn = $('#joinBtn'); btn.disabled = true; btn.textContent = t('joinChecking');
    let existing = null;
    try{
      const access = normAccess((await fetchFarmFile(joinPending.farm + '-access')).data);
      existing = access.members.find(p=> memberKey(p.name) === key) || null;
    }catch(e){
      // A locked farm doesn't show the worker list before joining: the server matches the name.
      if(joinPending.fk){ btn.disabled = false; btn.textContent = t('joinBtn'); await registerJoin(name, 2); return; }
      setJoinError(2, t('joinFailed'));
      btn.disabled = false; btn.textContent = t('joinBtn');
      return;
    }
    btn.disabled = false; btn.textContent = t('joinBtn');
    // Someone already joined with this name from another phone: same person, or a different worker?
    if(existing && !existing.devices.some(x=> x.id === deviceId())){
      joinPending.name = name;
      joinPending.existingName = existing.name;
      $('#joinConfirmQ').textContent = t('joinExistsQ').replace('{n}', existing.name);
      $('#joinSameSub').textContent = t('joinSameSub').replace('{n}', existing.name);
      setJoinError(3, '');
      $('#joinStep2').hidden = true; $('#joinConfirm').hidden = false;
      setTimeout(()=> $('#joinSameBtn').focus(), 60);
      return;
    }
    await registerJoin(name, 2);
  }
  async function registerJoin(name, errStep){
    const farm = joinPending.farm, id = deviceId(), joinedAt = Date.now();
    const btns = ['#joinBtn', '#joinSameBtn', '#joinDiffBtn'].map(sel=> $(sel));
    btns.forEach(b=> b.disabled = true);
    const mainBtn = errStep === 3 ? $('#joinSameBtn') : $('#joinBtn');
    const label = mainBtn.textContent; mainBtn.textContent = t('joinJoining');
    try{
      if(joinPending.fk){
        // The sync server checks the farm password, gives this phone its key and adds it to the Workers list.
        const err = await FarmKey.signIn(farm, joinPending.pw, name, id);
        if(err){ setJoinError(errStep, err); return; }
      } else await updateAccessFile(farm, (d)=>{
        // This phone belongs to whoever it joins as; the same name (confirmed as the same person) gets this phone added.
        d.members.forEach(p=>{ p.devices = p.devices.filter(x=> x.id !== id); });
        d.members = d.members.filter(p=> p.devices.length);
        let person = d.members.find(p=> memberKey(p.name) === memberKey(name));
        if(!person){ person = { id: crypto.randomUUID ? crypto.randomUUID() : 'w-' + joinedAt + '-' + Math.random().toString(16).slice(2), name, joinedAt, devices: [] }; d.members.push(person); }
        person.devices.push({ id, device: deviceLabel(), joinedAt });
        name = person.name;
      });
      saveMember({ farm, id, name, joinedAt });
      try{ CWStore.setItem('crew-farm', farm); }catch(e){}
      if($('#nameInput') && !$('#nameInput').value) $('#nameInput').value = name;
      joinPending = null;
      $('#joinConfirm').hidden = true;
      hideJoin();
      hideLoadErrorOverlay();
      showToast(t('joinWelcome').replace('{n}', name).replace('{f}', farm));
      const ok = await initGithub();
      if(ok) renderAll();
    }catch(e){
      console.warn('Join failed', e);
      setJoinError(errStep, t('joinFailed'));
    }finally{
      btns.forEach(b=> b.disabled = false);
      mainBtn.textContent = label;
    }
  }
  function joinDifferentPerson(){
    if(!joinPending) return;
    (joinPending.takenKeys = joinPending.takenKeys || new Set()).add(memberKey(joinPending.name));
    $('#joinConfirm').hidden = true; $('#joinStep2').hidden = false;
    const inp = $('#joinNameInput');
    inp.value = joinPending.existingName + ' ';
    setJoinError(2, t('joinNeedDistinct').replace('{n}', joinPending.existingName));
    inp.focus();
    try{ inp.setSelectionRange(inp.value.length, inp.value.length); }catch(e){}
  }
  // Signs this phone out only when the server clearly says it's no longer on the list (never on a network error).
  let membershipCheckedAt = 0;
  async function checkMembership(){
    const me = loadMember();
    if(!me || !ghFarmName || Date.now() - membershipCheckedAt < 60000) return;
    // Signed in with a key: the sync server itself refuses this phone if the manager removes it.
    if(window.FarmKey && FarmKey.get(ghFarmName, 'worker')) return;
    membershipCheckedAt = Date.now();
    try{
      const access = normAccess((await fetchFarmFile(ghFarmName + '-access')).data);
      if(access.members.some(p=> p.devices.some(x=> x.id === me.id))) return;
      saveMember(null);
      ghPath = null;
      updateGithubStatusUI();
      showJoin(ghFarmName, t('joinRemoved'));
    }catch(e){}
  }
  async function leaveFarm(){
    const me = loadMember();
    if(!me || !confirm(t('leaveConfirm'))) return;
    if(window.FarmKey && FarmKey.get(me.farm, 'worker')){ await FarmKey.action('leave', { farm: me.farm }); FarmKey.set(me.farm, 'worker', null); }
    else{ try{ await updateAccessFile(me.farm, (d)=>{ d.members.forEach(p=>{ p.devices = p.devices.filter(x=> x.id !== me.id); }); d.members = d.members.filter(p=> p.devices.length); }); }catch(e){} }
    saveMember(null);
    ghPath = null;
    updateGithubStatusUI();
    closeOverlays();
    showJoin(me.farm);
  }
  function showLoadingOverlay(){ const el=$('#loadingOverlay'); if(el) el.classList.add('show'); }
  function hideLoadingOverlay(){ const el=$('#loadingOverlay'); if(el) el.classList.remove('show'); }
  function showLoadErrorOverlay(){ const el=$('#loadErrorOverlay'); if(el) el.classList.add('show'); }
  function hideLoadErrorOverlay(){ const el=$('#loadErrorOverlay'); if(el) el.classList.remove('show'); }
  async function connectGithub(){
    const name=$('#githubPathInput').value.trim();
    if(!name){ showToast(t('joinNeedFarm'), true); return; }
    ghFarmName=name; ghPath=sanitizeFarmFileName(name);
    try{ CWStore.setItem('crew-farm', ghFarmName); }catch(e){}
    loadPendingTicks();
    await pullFromGithub();
    updateGithubStatusUI();
    renderSyncStatus();
  }
  function applyData(rawText, silent){
    try{
      const parsed = JSON.parse(rawText);
      tasks = parsed.tasks || [];
      // reports are no longer stored in the main file — they live in their own file.
      // We keep whatever we already have locally (loaded separately if needed).
      history = parsed.history || [];
      batches = parsed.batches || [];
      events = parsed.events || [];
      tasks.forEach(tk=>{ if(!Array.isArray(tk.assignees)) tk.assignees = tk.assignee ? [tk.assignee] : []; });
      // Tasks assigned only to the manager stay in the main app (workers never see them)
      // (2026-10-25) the manager's name can change in Settings ("Sam" → "Sam Lee"), so a task for
      // "Sam", "Sam Lee" or "Manager" is the manager's; a task that also has a worker on it still shows.
      const mgr = String((parsed.settings && parsed.settings.manager) || '').trim().toLowerCase().replace(/\s+/g, ' ');
      const isMgr = a=>{ const n = String(a || '').trim().toLowerCase().replace(/\s+/g, ' '); if(!n) return false;
        if(n === 'manager' || n === 'farm manager') return true; if(!mgr) return false;
        return n === mgr || n === mgr.split(' ')[0] || n.split(' ')[0] === mgr; };
      tasks = tasks.filter(tk=> !(tk.assignees.length && tk.assignees.every(isMgr)));
      applyPendingTicksOverlay();
      if(parsed.settings){
        syncedDisplay = {
          theme: parsed.settings.theme || 'light',
          batchBadgeStyle: parsed.settings.batchBadgeStyle || 'bottom-left',
          showIcons: parsed.settings.showIcons !== false,
          showWeather: parsed.settings.showWeather !== false,
          weatherUnit: parsed.settings.weatherUnit === 'fahrenheit' ? 'fahrenheit' : 'celsius',
          weatherLocation: parsed.settings.weatherLocation || null,
          prodwiseFarm: String(parsed.settings.prodwiseFarm || '').trim(),
          feedOff: parsed.settings.feedOff && Array.isArray(parsed.settings.feedOff.days) ? parsed.settings.feedOff.days : [],
          guide: parsed.settings.guide || null
        };
        syncedProblemTypes = Array.isArray(parsed.settings.problemTypes) ? parsed.settings.problemTypes : null;
        renderTypeGrid();
        setTimeout(()=> refreshWeather(false), 0);
      }
      applySettings();
      renderAll();
      checkOverdueOnLoad();
    }catch(e){ if(!silent) showToast(t('readFail'), true); }
  }
  // ---------- Sync status dot ----------
  let syncState = 'idle';
  let lastSyncAt = null;
  function timeAgo(ts){
    const m = Math.floor((Date.now() - ts) / 60000);
    if(m < 1) return t('justNow');
    if(m < 60) return t('agoMin').replace('{n}', m);
    const h = Math.floor(m / 60);
    if(h < 24) return t('agoHour').replace('{n}', h);
    return new Date(ts).toLocaleDateString(undefined,{month:'short', day:'numeric'});
  }
  function renderSyncStatus(){
    const el = $('#syncIndicator');
    if(!el) return;
    const waiting = pendingTicks.size + loadPendingReports().length;
    let cls, text, short;
    if(!ghPath){ cls = 'local'; text = t('notConnected'); short = t('ssLocal'); }
    else if(!navigator.onLine){ cls = 'offline'; text = waiting ? t('offlineWaiting').replace('{n}', waiting) : t('offline'); short = t('ssOffline'); }
    else if(syncState === 'syncing' || tickFlushInFlight){ cls = 'syncing'; text = t('saving'); short = t('ssSaving'); }
    else if(syncState === 'error'){ cls = 'error'; text = t('notSavedRetry'); short = t('ssError'); }
    else if(waiting){ cls = 'syncing'; text = t('saving'); short = t('ssSaving'); }
    else if(lastSyncAt){ cls = 'ok'; text = `${t('synced')} · ${timeAgo(lastSyncAt)}`; short = t('ssOk'); }
    else { cls = 'syncing'; text = t('connecting'); short = t('ssSaving'); }
    $('#syncShort').textContent = short;
    el.className = 'sync-status ' + cls;
    $('#syncCount').textContent = waiting ? String(waiting) : '';
    $('#syncLabel').textContent = text;
    el.title = text;
    el.setAttribute('aria-label', text);
  }
  function markSynced(){ syncState = 'idle'; lastSyncAt = Date.now(); renderSyncStatus(); }

  // ---------- Last-known data (for opening the app with no signal) ----------
  function cacheKey(){ return 'crew-last-data-' + (ghPath || 'none'); }
  function cacheData(d){ try{ CWStore.setItem(cacheKey(), JSON.stringify(d)); }catch(e){} }
  function loadCachedData(){ try{ const raw = CWStore.getItem(cacheKey()); return raw ? JSON.parse(raw) : null; }catch(e){ return null; } }
  async function pullFromGithub(silent, onlyIfChanged){
    if(!ghPath) return false;
    try{
      const res = await fetch(`${WORKER_URL}/?farm=${encodeURIComponent(ghFarmName)}`);
      if(!res.ok && res.status!==404) throw new Error('Sync server responded '+res.status);
      const result = await res.json();
      if(res.status===404 || result.notFound){ if(!silent) showToast(t('noDataYet'), true); return false; }
      if(onlyIfChanged && result.sha && result.sha === ghSha){ markSynced(); return true; }   // idle check: nothing new, leave the screen alone
      ghSha = result.sha;
      cacheData(result.data);
      applyData(JSON.stringify(result.data), silent);
      markSynced();
      checkMembership();
      pullViewerReports();
      if(pendingTicks.size) scheduleTickFlush(200);
      setTimeout(flushPendingReports, 100);
      if(!silent) showToast(t('refreshed'));
      return true;
    }catch(e){
      console.error(e);
      renderSyncStatus();
      if(!silent) showToast(t('refreshFail'), true);
      return false;
    }
  }

  // ---------- Task ticks: offline-safe queue ----------
  // Every tick is saved on the phone first (CWStore) and sent in the
  // background. With no signal it just waits; nothing is rolled back. Ticks
  // are only removed from the queue once the server has them, and they stay
  // applied on top of any refresh until then.
  let pendingTicks = new Map();
  let tickFlushTimer = null;
  let tickFlushInFlight = false;
  let tickRetryDelay = 0;
  let offlineNoticeShown = false;
  function ticksStorageKey(){ return 'crew-pending-ticks-' + (ghPath || 'none'); }
  function loadPendingTicks(){
    try{ pendingTicks = new Map(Object.entries(JSON.parse(CWStore.getItem(ticksStorageKey()) || '{}'))); }
    catch(e){ pendingTicks = new Map(); }
  }
  function savePendingTicks(){
    try{
      if(pendingTicks.size) CWStore.setItem(ticksStorageKey(), JSON.stringify(Object.fromEntries(pendingTicks)));
      else CWStore.removeItem(ticksStorageKey());
    }catch(e){}
  }
  function applyPendingTicksOverlay(){
    pendingTicks.forEach((status, id)=>{
      if(id.startsWith('sub:')){ const [, tid, sid] = id.split(':'); const tk = tasks.find(x=> x.id === tid); const st = tk && (tk.subs || []).find(x=> x.id === sid); if(st) st.done = status === 'done'; return; }
      const tk = tasks.find(x=> x.id === id);
      if(tk) tk.status = status;
    });
  }
  // A task made from a problem report: the report follows it (done -> Resolved,
  // reopened -> back to In progress if it was resolved by the task). Same rule as the main app.
  const linkedReportQueue = new Map();
  let linkedReportTimer = null;
  function queueLinkedReport(tk){
    if(!tk || !tk.linkedReportId) return;
    linkedReportQueue.set(tk.linkedReportId, tk.status === 'done');
    const local = reports.find(r=> r.id === tk.linkedReportId);
    if(local) applyLinkedReportStatus(local, tk.status === 'done');
    clearTimeout(linkedReportTimer);
    linkedReportTimer = setTimeout(flushLinkedReports, 1200);
  }
  function applyLinkedReportStatus(r, done){
    const now = new Date().toISOString();
    const me = (loadMember() || {}).name || '';
    if(done && r.status !== 'Resolved'){ r.status = 'Resolved'; r.autoResolved = true; r.resolvedAt = r.resolvedAt || now; r.updatedAt = now; if(me) r.resolvedBy = me; return true; }
    if(!done && r.status === 'Resolved' && r.autoResolved){ r.status = 'In Progress'; r.resolvedAt = null; r.autoResolved = false; r.updatedAt = now; delete r.resolvedBy; return true; }
    return false;
  }
  // Repair jobs (no task): the worker taps Fixed / Undo on the maintenance page
  function applyRepairFixed(r, fixed){
    const now = new Date().toISOString();
    if(fixed && r.status !== 'Resolved'){ r.status = 'Resolved'; r.resolvedAt = now; r.updatedAt = now; r.resolvedBy = tickerName(); r.fixedInViewer = true; return true; }
    if(!fixed && r.status === 'Resolved' && r.fixedInViewer){ r.status = 'In Progress'; r.resolvedAt = null; r.updatedAt = now; delete r.resolvedBy; delete r.fixedInViewer; return true; }
    return false;
  }
  function applyQueuedReport(r, v){ return typeof v === 'string' ? applyRepairFixed(r, v === 'fix') : applyLinkedReportStatus(r, v); }
  // A pull must not undo a tap that hasn't reached the farm file yet
  function reapplyQueuedReports(){ linkedReportQueue.forEach((v, id)=>{ const r = reports.find(x=> x.id === id); if(r) applyQueuedReport(r, v); }); }
  function setRepairFixed(id, fixed){
    linkedReportQueue.set(id, fixed ? 'fix' : 'unfix');
    const r = reports.find(x=> x.id === id);
    if(r) applyRepairFixed(r, fixed);
    clearTimeout(linkedReportTimer);
    linkedReportTimer = setTimeout(flushLinkedReports, 900);
    renderAll();
  }
  async function flushLinkedReports(attempt){
    attempt = attempt || 1;
    const rn = reportsFarmName();
    if(!ghPath || !rn || !linkedReportQueue.size) return;
    if(!navigator.onLine){ linkedReportTimer = setTimeout(flushLinkedReports, 15000); return; }
    const batch = new Map(linkedReportQueue);
    try{
      const url = `${WORKER_URL}/?farm=${encodeURIComponent(rn)}`;
      const getRes = await fetch(url);
      if(!getRes.ok) throw new Error('GET reports ' + getRes.status);
      const fresh = await getRes.json();
      if(!fresh || fresh.notFound) { batch.forEach((v,k)=> linkedReportQueue.delete(k)); return; }
      const d = fresh.data || {};
      const list = Array.isArray(d) ? d : (d.reports || []);
      let changed = false;
      batch.forEach((done, id)=>{ const r = list.find(x=> x.id === id); if(r && applyQueuedReport(r, done)) changed = true; });
      if(changed){
        const putRes = await fetch(url, { method:'PUT', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ sha: fresh.sha, data: { reports: list } }) });
        if(putRes.status === 409 && attempt < 4){ await new Promise(r=> setTimeout(r, 300*attempt)); return flushLinkedReports(attempt+1); }
        if(!putRes.ok) throw new Error('PUT reports ' + putRes.status);
        reports = list.concat(loadPendingReports().filter(r=> !list.some(x=> x.id === r.id)));
      }
      batch.forEach((done, id)=>{ if(linkedReportQueue.get(id) === done) linkedReportQueue.delete(id); });
    }catch(e){
      console.warn('Linked report update failed — the manager app will catch up on its next sync', e);
      if(attempt < 4) linkedReportTimer = setTimeout(()=> flushLinkedReports(attempt+1), 4000*attempt);
    }
  }
  // Who ticked each task (and when), kept with the tick until it reaches the farm file
  const TICK_WHO_KEY = 'crew-tick-who';
  function loadTickWho(){ try{ return JSON.parse(CWStore.getItem(TICK_WHO_KEY) || '{}') || {}; }catch(e){ return {}; } }
  function saveTickWho(m){ try{ CWStore.setItem(TICK_WHO_KEY, JSON.stringify(m)); }catch(e){} }
  function tickerName(){ const me = loadMember(); return (me && me.name ? String(me.name).trim() : '') || 'Worker'; }
  function setTaskStatusLocal(id, status){
    const tk = tasks.find(x=> x.id === id);
    if(!tk) return null;
    tk.status = status;
    const who = loadTickWho();
    if(status === 'done'){ tk.doneBy = tickerName(); tk.doneAt = new Date().toISOString(); who[id] = { by: tk.doneBy, at: tk.doneAt }; }
    else { delete tk.doneBy; delete tk.doneAt; who[id] = null; }
    saveTickWho(who);
    // the manager hears when a high-priority task is finished
    queueLinkedReport(tk);
    pendingTicks.set(id, status);
    savePendingTicks();
    renderAll();
    scheduleTickFlush(900);
    return tk;
  }
  // Subtasks (2026-10-24): a step tick rides the same queue as task ticks, keyed 'sub:<taskId>:<stepId>'.
  // The last step ticks the task; unticking a step re-opens it.
  const viewerSubsOpen = new Set(), viewerSubsClosed = new Set();   // a task with section headings (Shed prep) starts open
  function viewerSubsIsOpen(tk){ return (tk.subs || []).some(x=> x.sec) ? !viewerSubsClosed.has(tk.id) : viewerSubsOpen.has(tk.id); }
  function setSubLocal(tid, sid, done){
    const tk = tasks.find(x=> x.id === tid); const st = tk && (tk.subs || []).find(x=> x.id === sid); if(!st) return;
    st.done = done; const key = 'sub:' + tid + ':' + sid, who = loadTickWho();
    if(done){ st.doneBy = tickerName(); st.doneAt = new Date().toISOString(); who[key] = { by: st.doneBy, at: st.doneAt }; }
    else { delete st.doneBy; delete st.doneAt; who[key] = null; }
    saveTickWho(who);
    pendingTicks.set(key, done ? 'done' : 'open'); savePendingTicks();
    const all = (tk.subs || []).every(x=> x.done);
    if(done && all && tk.status !== 'done'){ setTaskStatusLocal(tid, 'done'); return; }
    if(!done && tk.status === 'done'){ setTaskStatusLocal(tid, 'open'); return; }
    renderAll(); scheduleTickFlush(900);
  }
  function viewerToggleSubs(tk){
    const a = tk.subs || [];
    if(a.some(x=> x.sec)){ if(viewerSubsClosed.has(tk.id)) viewerSubsClosed.delete(tk.id); else viewerSubsClosed.add(tk.id); }
    else if(viewerSubsOpen.has(tk.id)) viewerSubsOpen.delete(tk.id); else viewerSubsOpen.add(tk.id);
    renderAll();
  }
  // ticked steps are shown at the bottom (2026-10-28); the saved order stays, so unticking puts a step back
  function subsShown(a){ a = Array.isArray(a) ? a : []; return a.filter(x=> !x.done).concat(a.filter(x=> x.done)); }
  function subsBlockEl(tk){
    const a = subsShown(tk.subs); if(!a.length) return null;
    const done = a.filter(x=> x.done).length, open = viewerSubsIsOpen(tk);
    const box = document.createElement('div'); box.className = 'tsubs' + (open ? ' open' : '');
    box.innerHTML = `<button type="button" class="tsubs-bar" aria-expanded="${open}"><span class="tsubs-pb"><i style="width:${Math.round(done / a.length * 100)}%"></i></span><span class="tsubs-n">${done}/${a.length} steps</span><span class="tsubs-car" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></span></button>${open ? `<div class="tsubs-list">${a.map((x, i)=> `${x.sec && x.sec !== (a[i - 1] || {}).sec ? `<div class="tsubs-h">${escapeHtml(x.sec)}</div>` : ''}<button type="button" class="tsub${x.done ? ' done' : ''}" data-sid="${escapeHtml(x.id)}" aria-pressed="${!!x.done}"><span class="tsub-cb" aria-hidden="true">${x.done ? '✓' : ''}</span><span class="tsub-t">${escapeHtml(x.t)}${x.done && x.doneBy ? `<small>${escapeHtml(x.doneBy)}</small>` : ''}${x.note ? `<small class="tsub-note">📝 ${escapeHtml(x.note)}</small>` : ''}</span></button>`).join('')}</div>` : ''}`;
    box.querySelector('.tsubs-bar').addEventListener('click', (e)=>{ e.stopPropagation(); const now = Date.now(); if(now - (subsBlockEl.last || 0) < 400) return; subsBlockEl.last = now;   // one tap = one toggle
      viewerToggleSubs(tk); });
    box.querySelectorAll('.tsub').forEach(b=> b.addEventListener('click', (e)=>{ e.stopPropagation(); const now = Date.now(); if(now - (subsBlockEl.lastTick || 0) < 400) return; subsBlockEl.lastTick = now;
      if(!ghPath){ showToast(t('connectToSave'), true); return; }
      const st = a.find(x=> x.id === b.dataset.sid); if(st) setSubLocal(tk.id, st.id, !st.done); }));
    return box;
  }
  // ---- The steps window (2026-10-28) ----
  Object.assign(TRANSLATIONS.en, { vsTapOpen:'tap to open', vsAllDone:'All steps done', vsSteps:'Steps', vsOf:'{d} of {n} done', vsDoneNote:'All steps done — the task is ticked off.' });
  Object.assign(TRANSLATIONS.es, { vsTapOpen:'toca para abrir', vsAllDone:'Todos los pasos hechos', vsSteps:'Pasos', vsOf:'{d} de {n} hechos', vsDoneNote:'Todos los pasos hechos — la tarea queda marcada.' });
  Object.assign(TRANSLATIONS.tl, { vsTapOpen:'i-tap para buksan', vsAllDone:'Tapos lahat ng hakbang', vsSteps:'Mga hakbang', vsOf:'{d} sa {n} tapos', vsDoneNote:'Tapos lahat ng hakbang — tapos na ang gawain.' });
  Object.assign(TRANSLATIONS.id, { vsTapOpen:'ketuk untuk buka', vsAllDone:'Semua langkah selesai', vsSteps:'Langkah', vsOf:'{d} dari {n} selesai', vsDoneNote:'Semua langkah selesai — tugas tercentang.' });
  const VS_TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
  function vsRingSvg(d, n, all){
    if(all) return '<svg class="sr-svg" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="#0F8A75"/><path d="M13 20.5l4.5 4.5L27 15" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const r = 16, c = 2 * Math.PI * r, off = c * (1 - (n ? d / n : 0));
    return `<svg class="sr-svg" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="${r}" fill="none" class="sr-tr" stroke-width="4"/><circle cx="20" cy="20" r="${r}" fill="none" stroke="#0F8A75" stroke-width="4" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 20 20)"/><text x="20" y="24" text-anchor="middle" class="sr-tx">${d}/${n}</text></svg>`;
  }
  let vsId = null;
  function vsOpen(id){
    vsId = id;
    let ov = $('#vsSheet');
    if(!ov){
      ov = document.createElement('div'); ov.id = 'vsSheet'; ov.className = 'vs-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
      document.body.appendChild(ov);
      ov.addEventListener('click', (e)=>{
        if(e.target === ov || e.target.closest('[data-vs-close]')){ vsClose(); return; }
        const b = e.target.closest('[data-vs-tick]'); if(!b) return;
        const now = Date.now(); if(now - (vsOpen.last || 0) < 350) return; vsOpen.last = now;
        if(!ghPath){ showToast(t('connectToSave'), true); return; }
        const tk = tasks.find(x=> x.id === vsId), st = tk && (tk.subs || []).find(x=> x.id === b.dataset.vsTick);
        if(st) setSubLocal(tk.id, st.id, !st.done);
      });
      document.addEventListener('keydown', (e)=>{ if(e.key === 'Escape' && $('#vsSheet.open')) vsClose(); });
    }
    vsRender(); ov.classList.add('open'); document.body.classList.add('vs-lock');
  }
  function vsClose(){ const ov = $('#vsSheet'); if(ov) ov.classList.remove('open'); document.body.classList.remove('vs-lock'); vsId = null; }
  function vsRender(){
    const ov = $('#vsSheet'); if(!ov || !vsId) return;
    const tk = tasks.find(x=> x.id === vsId); if(!tk || !(tk.subs || []).length){ vsClose(); return; }
    const a = subsShown(tk.subs), d = a.filter(x=> x.done).length, all = tk.status === 'done';
    const keep = ov.querySelector('.vs-list') ? ov.querySelector('.vs-list').scrollTop : 0;
    const meta = [tk.prep ? `Shed ${tk.prep.shed} · Preparation` : '', (tk.assignees || []).join(', ')].filter(Boolean).join(' · ');
    ov.innerHTML = `<div class="vs-sheet"><div class="vs-grab" aria-hidden="true"></div>
      <div class="vs-head"><div class="vs-ht"><h3>${escapeHtml(tk.name)}</h3>${meta ? `<p>${escapeHtml(meta)}</p>` : ''}</div><button type="button" class="vs-x" data-vs-close aria-label="Close">✕</button></div>
      <div class="vs-prog"><span class="vs-bar"><i style="width:${Math.round(d / a.length * 100)}%"></i></span><small>${escapeHtml(t('vsOf').replace('{d}', d).replace('{n}', a.length))}</small></div>
      ${tk.notes ? `<div class="vs-note">📝 ${escapeHtml(tk.notes)}</div>` : ''}${tk.prepNote ? `<div class="vs-note">📝 ${escapeHtml(tk.prepNote)}</div>` : ''}
      ${all ? `<div class="vs-alldone">✓ ${escapeHtml(t('vsDoneNote'))}</div>` : ''}
      <div class="vs-list">${a.map((x, i)=> `${x.sec && x.sec !== (a[i - 1] || {}).sec ? `<div class="vs-sec">${escapeHtml(x.sec)}</div>` : ''}<button type="button" class="vs-step${x.done ? ' done' : ''}" data-vs-tick="${escapeHtml(x.id)}" aria-pressed="${!!x.done}"><span class="vs-n">${i + 1}</span><span class="vs-t"><span class="vs-nm">${escapeHtml(x.t)}</span>${x.note ? `<small>📝 ${escapeHtml(x.note)}</small>` : ''}${x.done && x.doneBy ? `<small>${escapeHtml(x.doneBy)}${x.doneAt ? ' · ' + escapeHtml(new Date(x.doneAt).toLocaleTimeString(undefined, { hour:'numeric', minute:'2-digit', hour12:true })) : ''}</small>` : ''}</span><span class="vs-box" aria-hidden="true">${x.done ? VS_TICK : ''}</span></button>`).join('')}</div></div>`;
    const l = ov.querySelector('.vs-list'); if(l) l.scrollTop = keep;
  }
  function toggleTaskDoneInViewer(id){
    const tk = tasks.find(x=> x.id === id);
    if(!tk) return;
    const prev = tk.status === 'done' ? 'done' : 'open';
    const next = prev === 'done' ? 'open' : 'done';
    setTaskStatusLocal(id, next);
    offerUndo(`${next === 'done' ? t('markedDone') : t('reopenedTask')}: ${tk.name}`, ()=> setTaskStatusLocal(id, prev));
  }
  function scheduleTickFlush(delay){
    clearTimeout(tickFlushTimer);
    tickFlushTimer = setTimeout(flushTicks, delay);
  }
  function noteOffline(){
    if(offlineNoticeShown) return;
    offlineNoticeShown = true;
    showToast(t('savedOnPhone'));
  }
  async function flushTicks(){
    if(!ghPath || pendingTicks.size === 0){ renderSyncStatus(); return; }
    if(tickFlushInFlight){ scheduleTickFlush(500); return; }
    if(!navigator.onLine){ noteOffline(); renderSyncStatus(); return; }
    tickFlushInFlight = true;
    syncState = 'syncing';
    renderSyncStatus();
    const batch = new Map(pendingTicks);
    let merged = null;
    try{ merged = await pushStatusChangesWithRetry(batch, 1); }
    finally{ tickFlushInFlight = false; }
    if(merged){
      // Only clear ticks that haven't been changed again since this batch was sent.
      batch.forEach((status, id)=>{ if(pendingTicks.get(id) === status) pendingTicks.delete(id); });
      { const who = loadTickWho(); let ch = false; batch.forEach((st, id)=>{ if(!pendingTicks.has(id) && id in who){ delete who[id]; ch = true; } }); if(ch) saveTickWho(who); }
      savePendingTicks();
      tickRetryDelay = 0;
      offlineNoticeShown = false;
      cacheData(merged);
      applyData(JSON.stringify(merged), true);
      markSynced();
      if(pendingTicks.size) scheduleTickFlush(300);
    } else {
      syncState = navigator.onLine ? 'error' : 'idle';
      if(!navigator.onLine) noteOffline();
      renderSyncStatus();
      tickRetryDelay = Math.min(tickRetryDelay ? tickRetryDelay * 2 : 5000, 60000);
      scheduleTickFlush(tickRetryDelay);
    }
  }

  // ---------- Undo toast ----------
  let undoAction = null, undoTimer = null;
  function offerUndo(label, fn){
    undoAction = fn;
    let el = $('#undoToast');
    if(!el){
      el = document.createElement('div');
      el.id = 'undoToast';
      el.className = 'undo-toast';
      el.innerHTML = '<span class="undo-msg"></span><button type="button"></button>';
      document.body.appendChild(el);
      el.querySelector('button').addEventListener('click', performUndo);
    }
    el.querySelector('.undo-msg').textContent = label;
    el.querySelector('button').textContent = t('undo');
    el.classList.add('show');
    clearTimeout(undoTimer);
    undoTimer = setTimeout(()=>{ el.classList.remove('show'); undoAction = null; }, 6000);
  }
  function performUndo(){
    const fn = undoAction;
    undoAction = null;
    clearTimeout(undoTimer);
    const el = $('#undoToast');
    if(el) el.classList.remove('show');
    if(fn) fn();
  }

  async function pushStatusChangesWithRetry(batch, attempt){
    if(!ghPath) return null;
    try{
      const res = await fetch(`${WORKER_URL}/?farm=${encodeURIComponent(ghFarmName)}`);
      if(!res.ok) throw new Error('Sync server responded '+res.status);
      const result = await res.json();
      const freshSha = result.sha;
      const freshContent = result.data;
      const freshTasks = freshContent.tasks || [];
      const who = loadTickWho();
      batch.forEach((newStatus, id)=>{
        if(id.startsWith('sub:')){
          const [, tid, sid] = id.split(':'); const i = freshTasks.findIndex(tk=> tk.id === tid); if(i === -1) return;
          const subs = (freshTasks[i].subs || []).map(x=> ({ ...x })); const st = subs.find(x=> x.id === sid); if(!st) return;
          const w = who[id]; st.done = newStatus === 'done';
          if(st.done && w){ st.doneBy = w.by; st.doneAt = w.at; } else if(!st.done){ delete st.doneBy; delete st.doneAt; }
          freshTasks[i] = Object.assign({}, freshTasks[i], { subs });
          return;
        }
        const idx = freshTasks.findIndex(tk=>tk.id===id);
        if(idx===-1) return;
        const upd = Object.assign({}, freshTasks[idx], { status:newStatus });
        const w = who[id];
        if(newStatus === 'done' && w){ upd.doneBy = w.by; upd.doneAt = w.at; }
        else if(newStatus !== 'done'){ delete upd.doneBy; delete upd.doneAt; }
        freshTasks[idx] = upd;
      });
      const merged = Object.assign({}, freshContent, { tasks:freshTasks });
      // Belt & suspenders: reports are no longer in the main file, but if an old
      // main file still carries a `reports` field, drop it so we don't push stale data.
      delete merged.reports;
      const putRes = await fetch(`${WORKER_URL}/?farm=${encodeURIComponent(ghFarmName)}`, {
        method:'PUT', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ sha: freshSha, data: merged })
      });
      if(putRes.status===409){
        if(attempt<4){ await new Promise(r=>setTimeout(r, 300*attempt)); return pushStatusChangesWithRetry(batch, attempt+1); }
        return null;
      }
      if(!putRes.ok) throw new Error('Sync server responded '+putRes.status);
      const putData = await putRes.json();
      if(putData && putData.sha) ghSha = putData.sha;
      return merged;
    }catch(e){
      console.error('Viewer status push failed', e);
      if(attempt<4 && navigator.onLine){ await new Promise(r=>setTimeout(r, 300*attempt)); return pushStatusChangesWithRetry(batch, attempt+1); }
      return null;
    }
  }

  // ---------- Reports: pending queue ----------
  // Reports live in their own file on the worker, keyed by `<farm>-reports`.
  // This means manager saves to the main file can never touch them.
  function reportsFarmName(){ return ghFarmName ? (ghFarmName + '-reports') : null; }

  function loadPendingReports(){
    try{ return JSON.parse(CWStore.getItem('crew-pending-reports')||'[]'); }catch(e){ return []; }
  }
  function savePendingReports(arr){
    try{ CWStore.setItem('crew-pending-reports', JSON.stringify(arr)); }catch(e){}
  }
  function addPendingReport(report){
    const pending = loadPendingReports();
    if(!pending.find(r => r.id === report.id)){
      pending.push(report);
      savePendingReports(pending);
    }
  }
  function removePendingReport(id){
    const pending = loadPendingReports().filter(r => r.id !== id);
    savePendingReports(pending);
  }
  async function flushPendingReports(){
    if(!ghPath) return;
    flushReportPhotos();
    const pending = loadPendingReports();
    if(pending.length === 0) return;
    const success = await pushReportsToGithub(pending, 1);
    if(success){
      pending.forEach(r => removePendingReport(r.id));
    }
    renderSyncStatus();
  }
  async function pushReportsToGithub(reportsToPush, attempt){
    if(!ghPath) return false;
    const rn = reportsFarmName();
    if(!rn) return false;
    try{
      const getRes = await fetch(`${WORKER_URL}/?farm=${encodeURIComponent(rn)}`);
      let freshReports = [];
      let freshSha = null;
      if(getRes.status === 404){
        freshReports = [];
      } else if(getRes.ok){
        const fresh = await getRes.json();
        if(fresh && fresh.notFound){
          freshReports = [];
        } else {
          const d = fresh.data || {};
          freshReports = Array.isArray(d) ? d : (d.reports || []);
          freshSha = fresh.sha;
        }
      } else {
        throw new Error('GET failed: ' + getRes.status);
      }
      const existingIds = new Set(freshReports.map(r => r.id));
      reportsToPush.forEach(r => {
        if(!existingIds.has(r.id)){
          freshReports.push(r);
          existingIds.add(r.id);
        }
      });
      const putRes = await fetch(`${WORKER_URL}/?farm=${encodeURIComponent(rn)}`, {
        method:'PUT',
        headers:{ 'Content-Type':'application/json' },
        body: JSON.stringify({ sha: freshSha, data: { reports: freshReports } })
      });
      if(putRes.status === 409){
        if(attempt < 4){ await new Promise(r=>setTimeout(r, 300*attempt)); return pushReportsToGithub(reportsToPush, attempt+1); }
        return false;
      }
      if(!putRes.ok) throw new Error('PUT failed: ' + putRes.status);
      reports = freshReports;
      reapplyQueuedReports();
      return true;
    }catch(e){
      console.error('Report push failed', e);
      if(attempt < 4){ await new Promise(r=>setTimeout(r, 300*attempt)); return pushReportsToGithub(reportsToPush, attempt+1); }
      return false;
    }
  }

  // ---------- Report Problem form ----------
  let pendingPhotoFile = null;
  let selectedType = null;
  // "What's the problem?" choices: the manager's list (farm settings), else the original list.
  // Original choices show in the worker's language; "Other" is always last.
  var DEFAULT_PROBLEM_TYPES = [
    {id:'feedSpill', name:'Feed Spill', k:'feedSpill'}, {id:'feederLine', name:'Feeder Line/Auger', k:'feederLine'},
    {id:'waterLeak', name:'Water Leak', k:'waterLeak'}, {id:'fan', name:'Fan', k:'fan'}, {id:'popDoor', name:'Pop Door', k:'popDoor'},
    {id:'silo', name:'Silo', k:'silo'}, {id:'safety', name:'Safety', k:'safety'}, {id:'lighting', name:'Lighting', k:'lighting'},
    {id:'electricity', name:'Electricity', k:'electricity'}, {id:'biosecurity', name:'Biosecurity', k:'biosecurity'} ];
  var syncedProblemTypes = null;
  function problemTypeLabel(p){ const tr = p.k ? t('pt_' + p.k) : ''; return (tr && tr !== 'pt_' + p.k) ? tr : p.name; }
  function renderTypeGrid(){
    const grid = document.getElementById('typeGrid'); if(!grid) return;
    const list = (syncedProblemTypes || DEFAULT_PROBLEM_TYPES || []).filter(p=> p && String(p.name || '').trim());
    const btn = (type, label, extra)=>{ const b = document.createElement('button'); b.type = 'button'; b.className = 'type-btn' + (extra || ''); b.dataset.type = type; if(selectedType === type) b.classList.add('selected'); const l = document.createElement('span'); l.className = 'pt-l'; l.textContent = label; b.appendChild(l); return b; };
    grid.innerHTML = '';
    list.forEach(p=> grid.appendChild(btn(String(p.name).trim(), problemTypeLabel(p))));
    grid.appendChild(btn('Other', t('pt_other'), ' type-other'));
    if(selectedType && selectedType !== 'Other' && !list.some(p=> String(p.name).trim() === selectedType)){ selectedType = null; if(typeof updateSubmitState === 'function') updateSubmitState(); }
  }
  let reportUrgent = false;
  function setReportUrgent(on){
    reportUrgent = !!on;
    document.querySelectorAll('.urg-seg .loc-opt').forEach(b=>{ const sel = (b.dataset.urgent === '1') === reportUrgent; b.classList.toggle('selected', sel); b.setAttribute('aria-checked', String(sel)); });
  }

  function generateReportCode(){
    let code = '';
    for(let i=0;i<4;i++){
      code += REPORT_CODE_CHARS.charAt(Math.floor(Math.random() * REPORT_CODE_CHARS.length));
    }
    return `${getFarmSlug()}-rpt-${code.toLowerCase()}`;
  }
  // Where the problem is: a shed number, or a place elsewhere on the farm.
  let reportLocMode = 'shed';
  function reportPlaceLabel(r){ return r.shed ? `Shed ${r.shed}` : (r.location || 'Around the farm'); }
  function setReportLocMode(mode){
    reportLocMode = mode === 'farm' ? 'farm' : 'shed';
    document.querySelectorAll('.loc-opt').forEach(b=>{ const on = b.dataset.loc === reportLocMode; b.classList.toggle('selected', on); b.setAttribute('aria-checked', String(on)); });
    $('#locShedRow').hidden = reportLocMode !== 'shed';
    $('#locFarmRow').hidden = reportLocMode !== 'farm';
    const nl = $('#notesLabel'); if(nl) nl.textContent = reportLocMode === 'shed' ? t('whereInShed') : t('whereExactly');
    updateSubmitState();
  }
  function renderPlaceChips(){
    const box = $('#placeChips'); if(!box) return;
    const cur = ($('#placeInput').value || '').trim();
    const places = (TRANSLATIONS[settings.lang || 'en'] || TRANSLATIONS.en).places || TRANSLATIONS.en.places;
    box.innerHTML = places.map(p=> `<button type="button" class="loc-chip${p === cur ? ' selected' : ''}" data-place="${escapeHtml(p)}" aria-pressed="${p === cur}">${escapeHtml(p)}</button>`).join('');
  }
  function updateSubmitState(){
    const hasPhoto = !!pendingPhotoFile;
    const hasType = !!selectedType && (selectedType !== 'Other' || ($('#otherTypeInput').value || '').trim().length > 0);
    const hasShed = reportLocMode === 'shed' ? ($('#shedInput').value || '').trim().length > 0 : ($('#placeInput').value || '').trim().length > 0;
    const hasName = ($('#nameInput').value || '').trim().length > 0;
    const btn = $('#submitReportBtn');
    const ready = hasPhoto && hasType && hasShed && hasName;
    if(btn) btn.disabled = !ready;
    // Say exactly what's still missing instead of a greyed-out button
    const hint = $('#submitHint');
    if(hint){
      const miss = [[hasPhoto,'needPhoto'],[hasType, selectedType === 'Other' ? 'needOther' : 'needType'],[hasShed,'needPlace'],[hasName,'needName']].filter(x=> !x[0]).map(x=> t(x[1]));
      hint.textContent = ready ? t('submitHint') : `${t('needPrefix')} ${miss.join(', ')}`;
      hint.classList.toggle('need', !ready);
    }
  }
  function resetReportForm(){
    pendingPhotoFile = null;
    selectedType = null;
    const preview = $('#photoPreview');
    if(preview){ preview.hidden = true; preview.removeAttribute('src'); }
    $('#photoCaptureEmpty').hidden = false;
    $('#photoRetake').hidden = true;
    $('#photoCapture').classList.remove('has-photo');
    $('#photoInput').value = '';
    document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('selected'));
    $('#otherTypeInput').value = ''; $('#otherTypeInput').hidden = true;
    setReportUrgent(false);
    $('#shedInput').value = '';
    $('#placeInput').value = '';
    renderPlaceChips();
    setReportLocMode('shed');
    $('#notesInput').value = '';
    // The worker's name: from joining the farm, else the last report
    let lastName = '';
    try{ lastName = CWStore.getItem('crew-reporter') || ''; }catch(e){}
    const me = loadMember();
    $('#nameInput').value = (me && me.name) || lastName;
    updateSubmitState();
  }
  function openReportProblem(){
    if(!ghPath){
      showToast(t('connectFirst'), true);
      return;
    }
    resetReportForm();
    openSheet('#reportProblemSheet');
  }
  function handlePhotoSelected(file){
    if(!file) return;
    pendingPhotoFile = file;
    const url = URL.createObjectURL(file);
    const preview = $('#photoPreview');
    preview.src = url;
    preview.hidden = false;
    $('#photoCaptureEmpty').hidden = true;
    $('#photoRetake').hidden = false;
    $('#photoCapture').classList.add('has-photo');
    updateSubmitState();
  }
  // ---------- Report photos (Cloudflare R2, via the photo worker) ----------
  // The photo is shrunk to a JPEG of ~150–300 KB, kept on the phone (IndexedDB)
  // until it's uploaded, and retried whenever reports are flushed. The report
  // carries the photo link from the start, so the manager sees it once it lands.
  function reportPhotoUrl(reportId){ return `${PHOTO_WORKER_URL}/photo/${getFarmSlug()}/${reportId}.jpg`; }
  function shrinkPhoto(file){
    return new Promise((resolve, reject)=>{
      const img = new Image();
      const src = URL.createObjectURL(file);
      img.onload = ()=>{
        URL.revokeObjectURL(src);
        const encode = (maxSide, q)=> new Promise(res=>{
          const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
          const c = document.createElement('canvas');
          c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          c.toBlob(b=> res(b), 'image/jpeg', q);
        });
        (async ()=>{
          let blob = await encode(1280, 0.72);
          if(blob && blob.size > 600 * 1024) blob = await encode(1024, 0.6);
          if(blob && blob.size > 780 * 1024) blob = await encode(800, 0.5);
          blob ? resolve(blob) : reject(new Error('could not shrink photo'));
        })();
      };
      img.onerror = ()=>{ URL.revokeObjectURL(src); reject(new Error('could not read photo')); };
      img.src = src;
    });
  }
  function photoDb(){
    return new Promise((resolve, reject)=>{
      const req = indexedDB.open(CWStore.PREFIX + 'crew_photos', 1);
      req.onupgradeneeded = ()=> req.result.createObjectStore('pending', { keyPath:'id' });
      req.onsuccess = ()=> resolve(req.result);
      req.onerror = ()=> reject(req.error);
    });
  }
  async function photoStore(mode, fn){
    const db = await photoDb();
    return new Promise((resolve, reject)=>{
      const tx = db.transaction('pending', mode);
      const out = fn(tx.objectStore('pending'));
      tx.oncomplete = ()=>{ db.close(); resolve(out && 'result' in out ? out.result : undefined); };
      tx.onerror = ()=>{ db.close(); reject(tx.error); };
    });
  }
  async function queueReportPhoto(reportId, url, file){
    try{
      const blob = await shrinkPhoto(file);
      await photoStore('readwrite', st=> st.put({ id: reportId, url, blob }));
    }catch(e){ console.warn('Photo not queued', e); }
    flushReportPhotos();
  }
  let photoFlushInFlight = false;
  async function flushReportPhotos(){
    if(photoFlushInFlight || !navigator.onLine || !window.indexedDB) return;
    photoFlushInFlight = true;
    try{
      const items = await photoStore('readonly', st=> st.getAll()) || [];
      for(const it of items){
        try{
          const res = await fetch(it.url, { method:'PUT', headers:{ 'Content-Type':'image/jpeg' }, body: it.blob });
          // 409 = already saved; 4xx other than 408/429 won't succeed on retry either
          if(res.ok || res.status === 409 || (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429)){
            await photoStore('readwrite', st=> st.delete(it.id));
          }
        }catch(e){ /* no signal or server down — keep it for next time */ }
      }
    }catch(e){ console.warn('Photo upload failed', e); }
    finally{ photoFlushInFlight = false; }
  }

  async function submitReportProblem(){
    if(!ghPath){ showToast(t('connectFirst'), true); return; }
    const shed = reportLocMode === 'shed' ? ($('#shedInput').value || '').trim() : '';
    const location = reportLocMode === 'farm' ? ($('#placeInput').value || '').trim().replace(/\s+/g, ' ') : '';
    const notes = ($('#notesInput').value || '').trim();
    const createdBy = ($('#nameInput').value || '').trim();
    const otherText = ($('#otherTypeInput').value || '').trim().replace(/\s+/g, ' ');
    const problemType = selectedType === 'Other' ? (otherText ? `Other — ${otherText}` : '') : selectedType;
    const photoFile = pendingPhotoFile;

    if(!(shed || location) || !createdBy || !problemType || !photoFile){
      showToast(t('fillAllFields'), true);
      return;
    }
    try{ CWStore.setItem('crew-reporter', createdBy); }catch(e){}

    const report = {
      id: 'rpt-' + (crypto.randomUUID ? crypto.randomUUID() : (Date.now()+'-'+Math.random().toString(16).slice(2))),
      code: generateReportCode(),
      createdAt: new Date().toISOString(),
      createdBy: createdBy,
      shed: shed,
      location: location,
      problemType: problemType,
      notes: notes,
      photoUrls: [],
      status: 'Open',
      updatedAt: new Date().toISOString(),
      resolvedAt: null,
      managerNotes: '',
      resolutionNotes: '',
      urgent: reportUrgent
    };

    report.photoUrls = [reportPhotoUrl(report.id)];
    queueReportPhoto(report.id, report.photoUrls[0], photoFile);
    reports.unshift(report);
    addPendingReport(report);

    closeOverlays();

    flushPendingReports();

    if(navigator.onLine){
      showToast(t('reportSubmitted'));
    } else {
      showToast(t('reportSavedOffline'));
    }
  }

  // ---------- Task rendering ----------
  const ASSIGNEE_PALETTE = ['#0F8A75','#3E7CB1','#7C6FA0','#2E8B8B','#B08D57','#5B7F3B','#3F5E8C','#A65B8C','#5C8A72','#6B4226'];
  function colorForAssignee(name){
    if(!name) return '#999';
    let hash = 0;
    for(let i=0;i<name.length;i++){ hash = name.charCodeAt(i) + ((hash<<5)-hash); }
    return ASSIGNEE_PALETTE[Math.abs(hash) % ASSIGNEE_PALETTE.length];
  }
  function initialsForAssignee(name){ return name.trim().charAt(0).toUpperCase(); }
  // Full names under the task (phones have no hover to reveal initials); the worker's own name is highlighted.
  function buildAssigneeNamesHtml(assignees){
    if(!assignees || !assignees.length) return '';
    const me = (typeof loadMember === 'function' && loadMember()) || null;
    const myName = me && me.name ? me.name.trim().toLowerCase() : '';
    const chips = assignees.map(name=>{
      const mine = myName && name.trim().toLowerCase() === myName;
      return `<span class="task-person${mine ? ' me' : ''}"><span class="tp-dot" style="background:${colorForAssignee(name)}" aria-hidden="true">${escapeHtml(initialsForAssignee(name))}</span><span class="tp-name">${escapeHtml(name)}${mine ? ` <span class="tp-you">(${escapeHtml(t('you'))})</span>` : ''}</span></span>`;
    }).join('');
    return `<span class="task-people" aria-label="${escapeHtml(t('assignedTo'))}: ${escapeHtml(assignees.join(', '))}">${chips}</span>`;
  }
  function buildAssigneeAvatarsHtml(assignees){
    if(!assignees || assignees.length===0) return '';
    const shown = assignees.slice(0,3);
    let html = '<span class="task-avatars">';
    shown.forEach(name=>{ html += `<span class="task-avatar" style="background:${colorForAssignee(name)}" title="${escapeHtml(name)}">${escapeHtml(initialsForAssignee(name))}</span>`; });
    if(assignees.length>3) html += `<span class="task-avatar more-avatar" title="${escapeHtml(assignees.slice(3).join(', '))}">+${assignees.length-3}</span>`;
    html += '</span>';
    return html;
  }
  const CHECK_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const UNDO_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none"><path d="M4 4v6h6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 13a8 8 0 1 1-2.6-6.4" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const openNotes = new Set();
  function buildMaintEntryCard(tk){
    const c = maintCounts(tk.date);
    const card = document.createElement('div');
    card.className = 'task-card mc-card' + (c.left ? '' : ' done');
    card.innerHTML = `<div class="task-card-row"><span class="task-icon sb-ic tone-muted">${MC_WRENCH}</span><span class="task-body"><span class="task-name"></span><span class="task-people"><span class="mc-meta${c.left ? '' : ' ok'}"></span></span></span><span class="mc-open" aria-hidden="true">›</span></div>`;
    card.querySelector('.task-name').textContent = tk.name;
    card.querySelector('.mc-meta').textContent = c.left ? `${c.left} ${t('mcLeft')}` : `✓ ${t('mcAllDoneShort')}`;
    card.addEventListener('click', ()=> openMaintPage(null));
    return card;
  }
  function buildReadOnlyTaskCard(tk){
    if(tk.__maintEntry) return buildMaintEntryCard(tk);
    const card=document.createElement('div');
    const isHighPriority = tk.priority === 'high' && tk.status!=='done';
    card.className='task-card'+(tk.status==='done'?' done':'')+(isHighPriority?' high-priority':'')+(tk.notes?' has-note':'')+(tk.notes&&openNotes.has(tk.id)?' note-open':'');
    card.dataset.id = tk.id;
    card.innerHTML = `<div class="task-card-row">${isHighPriority ? `<span class="priority-flag" title="${escapeHtml(t('highPriority'))}">🔥</span>` : ''}<span class="task-icon"></span><span class="task-body"><span class="task-name"></span>${tk.prep ? `<span class="prep-lab" title="Part of the Shed ${escapeHtml(String(tk.prep.shed))} preparation checklist">🧹 Shed ${escapeHtml(String(tk.prep.shed))} · Preparation</span>` : ''}${tk.notes ? `<span class="note-tag"><span aria-hidden="true">📝</span>${escapeHtml(t('noteLbl'))}<span class="nt-car" aria-hidden="true">▾</span></span>` : ''}${buildAssigneeNamesHtml(tk.assignees)}</span><button class="task-status-btn ${tk.status==='done'?'done':'open'}" type="button" title="${tk.status==='done'?'Reopen':'Mark done'}" aria-label="${tk.status==='done'?'Reopen task':'Mark task done'}">${tk.status==='done'?UNDO_ICON_SVG:CHECK_ICON_SVG}</button></div>${tk.notes ? `<div class="task-note-callout"><span class="tnc-icon">📝</span><span class="tnc-text"></span></div>` : ''}`;
    renderTaskIcon(card.querySelector('.task-icon'), tk.name, tk.icon);
    // A task made from a report carries its photo (tap to see it full size)
    const tRep = reportForTask(tk), tPh = tRep ? reportPhotos(tRep) : [];
    if(tPh.length){
      const ic = card.querySelector('.task-icon');
      const b = document.createElement('button'); b.type = 'button'; b.className = 'task-photo'; b.setAttribute('aria-label', 'View photo');
      const img = document.createElement('img'); img.alt = ''; img.loading = 'lazy'; img.src = tPh[0];
      img.addEventListener('error', ()=> b.replaceWith(ic));
      b.appendChild(img);
      b.addEventListener('click', (e)=>{ e.stopPropagation(); openMaintPhoto(tPh[0]); });
      ic.replaceWith(b);
    }
    card.querySelector('.task-name').textContent = tk.name;
    if(tk.status === 'done' && tk.doneBy){
      const db = document.createElement('span'); db.className = 'task-doneby';
      const d = tk.doneAt ? new Date(tk.doneAt) : null;
      db.textContent = '✓ ' + tk.doneBy + (d && !isNaN(d) ? ' · ' + d.toLocaleTimeString(undefined, { hour:'numeric', minute:'2-digit', hour12:true }) : '');
      card.querySelector('.task-name').after(db);
    }
    // A task with steps (2026-10-24): stands out, the whole card opens/closes its steps, and the steps sit under the
    // row so the ✓ button stays up by the name
    // A task with steps (2026-10-28, mockup M9P9KFQpGDfR7ZmZZ62GZm): tap it and its steps open in a window;
    // no tick button of its own — a ring shows how far along it is, and the last step ticks it
    const sb = Array.isArray(tk.subs) && tk.subs.length ? true : null;
    if(sb){
      const a = tk.subs, n = a.length, dn = a.filter(x=> x.done).length;
      card.classList.add('has-subs');
      const chip = document.createElement('span'); chip.className = 'subs-chip';
      chip.textContent = `☰ ${n} step${n === 1 ? '' : 's'}${tk.status === 'done' ? '' : dn ? ` · ${dn} done` : ''} · ${t('vsTapOpen')}`;
      card.querySelector('.task-name').after(chip);
      card.setAttribute('role', 'button'); card.setAttribute('aria-haspopup', 'dialog');
      card.addEventListener('click', (e)=>{
        if(e.target.closest('.task-photo, a')) return;
        e.stopPropagation(); vsOpen(tk.id);
      });
    }
    const mcheck = isMaintCheck(tk);
    if(mcheck){
      // One normal-size card: a short count line, the list itself opens on its own page
      card.classList.add('mc-card'); card.classList.remove('has-note', 'note-open');
      const c = maintCounts(tk.date);
      // The count rides on the same row as the name chips, so this card is no taller than any other task
      const meta = document.createElement('span');
      meta.className = 'mc-meta' + (c.left ? '' : ' ok');
      meta.textContent = c.left ? `${c.left} ${t('mcLeft')} ›` : c.total ? `✓ ${t('mcAllDoneShort')} ›` : `${t('mcNone')} ›`;
      const nt = card.querySelector('.note-tag'); if(nt) nt.remove();
      const cl = card.querySelector('.task-note-callout'); if(cl) cl.remove();
      const people = card.querySelector('.task-people');
      if(people) people.prepend(meta);
      else { const row = document.createElement('span'); row.className = 'task-people'; row.appendChild(meta); card.querySelector('.task-name').after(row); }
      card.addEventListener('click', (e)=>{ if(e.target.closest('.task-status-btn')) return; openMaintPage(tk.id); });
    }
    if(tk.prepNote){   // a shed prep job's note — always shown, so it's read before the job (2026-10-25)
      const pn = document.createElement('div'); pn.className = 'prep-jnote'; pn.textContent = '📝 ' + tk.prepNote;
      const row = card.querySelector('.task-card-row'); if(row) row.after(pn); else card.appendChild(pn);
    }
    if(tk.notes && !mcheck && !sb){
      card.querySelector('.tnc-text').textContent = tk.notes;
      card.setAttribute('aria-expanded', String(openNotes.has(tk.id)));
      card.addEventListener('click', (e)=>{
        if(e.target.closest('.task-status-btn')) return;
        const open = !card.classList.contains('note-open');
        card.classList.toggle('note-open', open); card.setAttribute('aria-expanded', String(open));
        if(open) openNotes.add(tk.id); else openNotes.delete(tk.id);
      });
    }
    const statusBtn = card.querySelector('.task-status-btn');
    // The maintenance check can only be ticked once every maintenance job that day is done
    const mcLeftN = mcheck && tk.status !== 'done' ? maintCounts(tk.date).left : 0;
    if(mcLeftN){
      statusBtn.classList.add('locked');
      statusBtn.title = t('mcLocked').replace('{n}', mcLeftN);
      statusBtn.setAttribute('aria-label', statusBtn.title);
      statusBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
    }
    if(sb && !mcheck){
      const a = tk.subs, dn = a.filter(x=> x.done).length, all = tk.status === 'done';
      statusBtn.className = 'task-status-btn sub-ring' + (all ? ' done' : '');
      statusBtn.innerHTML = vsRingSvg(dn, a.length, all);
      statusBtn.title = all ? t('vsAllDone') : `${dn}/${a.length} · ${t('vsTapOpen')}`;
      statusBtn.setAttribute('aria-label', statusBtn.title);
    }
    statusBtn.addEventListener('click', (e)=>{
      e.stopPropagation();
      if(sb && !mcheck){ vsOpen(tk.id); return; }
      if(!ghPath){ showToast(t('connectToSave'), true); return; }
      if(mcLeftN){ showToast(t('mcLocked').replace('{n}', mcLeftN), true); openMaintPage(tk.id); return; }
      toggleTaskDoneInViewer(tk.id);
    });
    return card;
  }
  let taskSort = (()=>{ try{ return CWStore.getItem('crew-sort') === 'name' ? 'name' : 'order'; }catch(e){ return 'order'; } })();
  // High-priority open tasks always come first; then A–Z or the manager's order
  function taskCmp(a,b){
    const pa = (a.priority === 'high' && a.status !== 'done') ? 0 : 1, pb = (b.priority === 'high' && b.status !== 'done') ? 0 : 1;
    if(pa !== pb) return pa - pb;
    if(taskSort === 'name') return String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity:'base', numeric:true });
    return (a.order || 0) - (b.order || 0) || (b.createdAt || 0) - (a.createdAt || 0);
  }
  function getAgendaTasks(){
    const todayKey=dateKey(new Date());
    let filtered;
    if(agendaFilter==='today'){ const dk = agendaDayKey(); filtered = tasks.filter(tk=> tk.date===dk && crewShows(tk)); }
    else if(agendaFilter==='week'){ const weekEnd=addDaysStr(todayKey,6); filtered = tasks.filter(tk=> tk.date && tk.date>=todayKey && tk.date<=weekEnd && crewShows(tk)); }
    else filtered = tasks.filter(tk=> tk.date && tk.date>=todayKey && crewShows(tk));
    return filtered.sort((a,b)=> a.date.localeCompare(b.date) || ((a.status==='done'?1:0)-(b.status==='done'?1:0)) || taskCmp(a,b));
  }
  // ---------- Day navigation (Today/Day tab) ----------
  function agendaDayKey(){ return agendaDate || dateKey(new Date()); }
  function goAgendaDay(key){
    agendaDate = key === dateKey(new Date()) ? null : key;
    agendaFilter = 'today';
    renderHero();
    renderAuditBars();
    renderList();
  }
  function shiftAgendaDay(delta){ goAgendaDay(addDaysStr(agendaDayKey(), delta)); }
  function nextDayWithTasks(afterKey){
    let best = null;
    tasks.forEach(tk=>{ if(tk.date && tk.date > afterKey && (!best || tk.date < best)) best = tk.date; });
    return best;
  }
  function dayName(key){
    const today = dateKey(new Date());
    if(key === today) return t('today');
    if(key === addDaysStr(today, 1)) return t('dnTomorrow');
    if(key === addDaysStr(today, -1)) return t('dnYesterday');
    return toDateObj(key).toLocaleDateString(undefined, { weekday:'long' });
  }
  function buildDayNav(){
    const key = agendaDayKey();
    const today = dateKey(new Date());
    const dayTasks = tasks.filter(tk=> tk.date === key && crewShows(tk));
    const done = dayTasks.filter(tk=> tk.status === 'done').length;
    const nav = document.createElement('div');
    nav.className = 'day-nav';
    const mkArrow = (txt, label, delta)=>{
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'dn-arrow'; b.textContent = txt; b.setAttribute('aria-label', label);
      b.addEventListener('click', ()=> shiftAgendaDay(delta));
      return b;
    };
    const center = document.createElement('div');
    center.className = 'dn-center';
    const main = document.createElement('span'); main.className = 'dn-main'; main.textContent = dayName(key);
    const sub = document.createElement('span'); sub.className = 'dn-sub';
    sub.textContent = toDateObj(key).toLocaleDateString(undefined, { day:'numeric', month:'long' }) + ' · '
      + (dayTasks.length ? t('dnDone').replace('{d}', done).replace('{n}', dayTasks.length) : t('dnNoTasks'));
    center.append(main, sub);
    nav.append(mkArrow('‹', t('dnPrev'), -1), center, mkArrow('›', t('dnNext'), 1));
    if(key !== today){
      const back = document.createElement('button');
      back.type = 'button'; back.className = 'dn-today'; back.textContent = t('today');
      back.addEventListener('click', ()=> goAgendaDay(today));
      nav.appendChild(back);
    }
    return nav;
  }
  function renderAgendaFilterBar(){
    const bar=$('#agendaFilterBar'); bar.innerHTML='';
    const dayTab = agendaDayKey() === dateKey(new Date()) ? t('today') : t('dnDay');
    [['today',dayTab],['week',t('thisWeek')],['upcoming',t('upcoming')]].forEach(([key,label])=>{
      const btn=document.createElement('button');
      btn.textContent=label; btn.className = agendaFilter===key ? 'active' : '';
      btn.addEventListener('click', ()=>{
        const wasOff = agendaDate !== null;
        if(key==='today') agendaDate = null;
        agendaFilter=key;
        if(wasOff && key==='today'){ renderHero(); renderAuditBars(); }
        renderList();
      });
      bar.appendChild(btn);
    });
    const so = document.createElement('button');
    so.type = 'button'; so.className = 'sort-btn' + (taskSort === 'name' ? ' on' : '');
    so.setAttribute('aria-pressed', String(taskSort === 'name'));
    so.title = t('sortTip');
    so.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/></svg><span></span>';
    so.setAttribute('aria-label', t('sortTip'));
    so.addEventListener('click', ()=>{ taskSort = taskSort === 'name' ? 'order' : 'name'; try{ CWStore.setItem('crew-sort', taskSort); }catch(e){} renderList(); showToast(taskSort === 'name' ? t('sortOnMsg') : t('sortOffMsg')); });
    bar.appendChild(so);
  }
  // ---------- Day card (replaces the old hero): follows the selected day ----------
  function renderHero(){
    const key = agendaDayKey();
    const todayKey = dateKey(new Date());
    const dayTasks = tasks.filter(tk=> tk.date === key && crewShows(tk));
    const done = dayTasks.filter(tk=> tk.status === 'done').length;
    const total = dayTasks.length;
    $('#dcMain').textContent = dayName(key);
    $('#dcToday').hidden = key === todayKey;
    $('#dcTodayLbl').textContent = t('today');
    $('#dcEyebrow').textContent = toDateObj(key).toLocaleDateString(undefined, { weekday:'short', day:'numeric', month:'short' });
    $('#dcSub').textContent = total ? t('dcDone').replace('{d}', done).replace('{n}', total) : t('dnNoTasks');
    const pct = total ? Math.round(done / total * 100) : 0;
    $('#dcPbar').style.width = pct + '%';
    $('#dcPbar').parentElement.style.display = total ? '' : 'none';
    $('#dcRing').style.background = `conic-gradient(#16191B 0 ${pct}%, rgba(255,255,255,0.5) ${pct}% 100%)`;
    $('#dcRingText').textContent = `${done}/${total}`;
    $('#dcPrev').setAttribute('aria-label', t('dnPrev'));
    $('#dcNext').setAttribute('aria-label', t('dnNext'));

    const chips = $('#dcChips');
    chips.innerHTML = '';
    batches
      .filter(b=> b.start && b.end && key >= b.start && key <= b.end)
      .sort((a,b)=> a.start.localeCompare(b.start))
      .forEach(b=>{
        const age = Math.round((toDateObj(key) - toDateObj(b.start)) / 86400000);
        const chip = document.createElement('span');
        chip.className = 'dc-chip';
        const dot = document.createElement('span');
        dot.className = 'dc-dot';
        dot.style.background = colorForBatchNumber(b.number);
        const txt = document.createElement('span');
        txt.textContent = `#${b.number} · ${t('day')} ${age}`;
        chip.append(dot, txt);
        chips.appendChild(chip);
      });
    renderHeroWeather();
    chips.style.display = chips.children.length ? 'flex' : 'none';
  }

  // ---------- Audit prep bar ----------
  // Shows only during an audit's 7-day prep window (prep week + audit day).
  // Collapsed it's one slim row: name, days left, progress. Tap to expand the
  // open prep tasks, which can be ticked off right there.
  const AUDIT_BAR_MAX_TASKS = 6;
  function loadOpenAuditBars(){
    try{ return new Set(JSON.parse(sessionStorage.getItem(CWStore.PREFIX + 'crew-open-audit-bars') || '[]')); }catch(e){ return new Set(); }
  }
  const openAuditBars = loadOpenAuditBars();
  function saveOpenAuditBars(){
    try{ sessionStorage.setItem(CWStore.PREFIX + 'crew-open-audit-bars', JSON.stringify([...openAuditBars])); }catch(e){}
  }
  function activeAuditPrepEvents(){
    const key = agendaDayKey();
    return events
      .filter(e=> e.date && key >= addDaysStr(e.date, -7) && key <= e.date)
      .sort((a,b)=> a.date.localeCompare(b.date));
  }
  // Events: name and countdown only (no task list — keeps the Today screen calm)
  function renderAuditBars(){
    const wrap = $('#auditBarSection');
    if(!wrap) return;
    wrap.innerHTML = '';
    const todayKey = dateKey(new Date());
    activeAuditPrepEvents().forEach(ev=>{
      const daysLeft = Math.round((toDateObj(ev.date) - toDateObj(agendaDayKey())) / 86400000);
      const bar = document.createElement('div');
      bar.className = 'audit-bar audit-bar-simple';
      bar.innerHTML = `<div class="audit-bar-head"><span class="ab-icon">📝</span><span class="ab-main"><span class="ab-title"></span></span><span class="ab-right"><span class="ab-days"></span></span></div>`;
      bar.querySelector('.ab-title').textContent = ev.batchNumber ? `${ev.name} · #${ev.batchNumber}` : ev.name;
      bar.querySelector('.ab-days').textContent = daysLeft <= 0 ? t('abToday') : daysLeft === 1 ? t('abTomorrow') : `${daysLeft} ${t('abDays')}`;
      wrap.appendChild(bar);
    });
    // Phones: audits/events outside their prep week, as one short line (desktop has the side list)
    const shown = new Set(activeAuditPrepEvents().map(ev=> ev.id));
    const later = events.filter(ev=> ev.date >= todayKey && !shown.has(ev.id)).sort((a,b)=> a.date.localeCompare(b.date)).slice(0, 3);
    if(later.length){
      const line = document.createElement('div');
      line.className = 'dc-upcoming';
      const lbl = document.createElement('span'); lbl.className = 'dc-upcoming-lbl'; lbl.textContent = t('comingUp');
      line.appendChild(lbl);
      later.forEach(ev=>{
        const d = Math.round((toDateObj(ev.date) - toDateObj(todayKey)) / 86400000);
        const chip = document.createElement('span'); chip.className = 'dc-up-chip';
        const dot = document.createElement('span'); dot.className = 'dc-dot'; dot.style.background = DEFAULT_EVENT_COLOR;
        const nm = document.createElement('span'); nm.textContent = ev.name;
        const when = document.createElement('b'); when.textContent = d === 0 ? t('abToday') : d === 1 ? t('abTomorrow') : t('inDays').replace('{n}', d);
        chip.append(dot, nm, when); line.appendChild(chip);
      });
      wrap.appendChild(line);
    }
  }

  let showDoneTasks = false;
  function renderList(){
    renderAgendaFilterBar();
    const wrap=$('#taskListSection'); wrap.innerHTML='';
    const dated=getAgendaTasks();
    if(dated.length===0){
      const dk = agendaDayKey();
      const emptyMsg = agendaFilter==='today'
        ? (dk === dateKey(new Date()) ? t('noTasksToday') : t('dnNoTasksOn').replace('{d}', toDateObj(dk).toLocaleDateString(undefined, { weekday:'long', day:'numeric', month:'long' })))
        : agendaFilter==='week' ? t('noTasksWeek') : t('noTasksUpcoming');
      const note=document.createElement('div'); note.className='empty-note'; note.textContent=emptyMsg;
      wrap.appendChild(note);
      if(agendaFilter==='today'){
        const nk = nextDayWithTasks(dk);
        if(nk){
          const n = tasks.filter(tk=> tk.date === nk).length;
          const label = [t('dnTomorrow')].includes(dayName(nk)) || dayName(nk) === t('today') ? dayName(nk)
            : toDateObj(nk).toLocaleDateString(undefined, { weekday:'short', day:'numeric', month:'short' });
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'dn-next';
          b.textContent = t('dnNextTasks').replace('{d}', label).replace('{n}', n);
          b.addEventListener('click', ()=> goAgendaDay(nk));
          wrap.appendChild(b);
        }
      }
      return;
    }
    const groups={}; dated.forEach(tk=>{ (groups[tk.date]=groups[tk.date]||[]).push(tk); });
    if(agendaFilter==='today'){
      // Maintenance jobs stay on their own page; one card opens it (the check task, or a stand-in card)
      const dk = agendaDayKey();
      const maint = dated.filter(isMaintTask);
      const main = dated.filter(tk=> !isMaintTask(tk));
      const needsEntry = maint.length && !main.some(isMaintCheck);
      const maintLeft = maint.some(tk=> tk.status !== 'done');
      const open = main.filter(tk=> tk.status!=='done'), done = main.filter(tk=> tk.status==='done');
      if(needsEntry && maintLeft) open.unshift({ __maintEntry: true, id: '__maint', name: t('mcCard'), date: dk, status: 'open' });
      else if(needsEntry) done.unshift({ __maintEntry: true, id: '__maint', name: t('mcCard'), date: dk, status: 'done' });
      if(!open.length){
        const fin = document.createElement('div'); fin.className = 'all-done-card';
        fin.innerHTML = '<span class="adc-icon">🎉</span><span class="adc-text"></span>';
        fin.querySelector('.adc-text').textContent = t('allDone');
        wrap.appendChild(fin);
      }
      const listEl=document.createElement('div'); listEl.className='list-tasks';
      open.forEach(tk=> listEl.appendChild(buildReadOnlyTaskCard(tk)));
      wrap.appendChild(listEl);
      if(done.length){
        const tog = document.createElement('button'); tog.type = 'button';
        tog.className = 'done-toggle' + (showDoneTasks ? ' open' : '');
        tog.setAttribute('aria-expanded', String(showDoneTasks));
        tog.textContent = `✓ ${t('doneCount').replace('{n}', done.length)} ${showDoneTasks ? '▴' : '▾'}`;
        tog.addEventListener('click', ()=>{ showDoneTasks = !showDoneTasks; renderList(); });
        wrap.appendChild(tog);
        if(showDoneTasks){
          const doneEl=document.createElement('div'); doneEl.className='list-tasks';
          done.forEach(tk=> doneEl.appendChild(buildReadOnlyTaskCard(tk)));
          wrap.appendChild(doneEl);
        }
      }
      return;
    }
    Object.keys(groups).sort().forEach(key=>{
      const groupEl=document.createElement('div'); groupEl.className='list-group';
      const doneCount=groups[key].filter(tk=>tk.status==='done').length;
      groupEl.innerHTML=`<div class="list-date"><span class="list-date-main"></span><span class="list-date-sub"></span></div>`;
      groupEl.querySelector('.list-date-main').textContent=formatFullWithWeekday(key);
      groupEl.querySelector('.list-date-sub').textContent=t('dnDone').replace('{d}', doneCount).replace('{n}', groups[key].length);
      const wxChip = buildDateWxChip(key);
      if(wxChip) groupEl.querySelector('.list-date-sub').prepend(wxChip);
      const listEl=document.createElement('div'); listEl.className='list-tasks';
      groups[key].forEach(tk=> listEl.appendChild(buildReadOnlyTaskCard(tk)));
      groupEl.appendChild(listEl); wrap.appendChild(groupEl);
    });
  }
  function renderAudits(){
    const wrap = $('#auditsSection'); wrap.innerHTML = '';
    const todayKey = dateKey(new Date());
    const upcoming = events.filter(e=> e.date >= todayKey).sort((a,b)=> a.date.localeCompare(b.date));
    const col = $('#auditsCol'); if(col) col.classList.toggle('is-empty', upcoming.length===0);
    if(upcoming.length===0){
      wrap.innerHTML = `<div class="empty-note">${t('noAudits')}</div>`;
      return;
    }
    upcoming.forEach(ev=>{
      const cs=addDaysStr(ev.date,-7), ce=addDaysStr(ev.date,-1);
      const isToday = ev.date===todayKey;
      const card = document.createElement('div'); card.className='audit-card'+(isToday?' audit-today':'');
      const daysLeft = Math.round((toDateObj(ev.date) - toDateObj(todayKey)) / 86400000);
      card.innerHTML = `<span class="audit-swatch" style="background:${DEFAULT_EVENT_COLOR}"></span><div class="audit-body"><div class="audit-name"></div><div class="audit-sub"></div></div>${isToday?'<span class="audit-today-badge"></span>':'<span class="audit-when"></span>'}`;
      card.querySelector('.audit-name').textContent = ev.batchNumber ? `${ev.name} (${t('batch')} #${ev.batchNumber})` : ev.name;
      const sub = card.querySelector('.audit-sub');
      sub.innerHTML = '<span class="audit-date"></span><span class="audit-prep"></span>';
      sub.querySelector('.audit-date').textContent = formatFull(ev.date);
      sub.querySelector('.audit-prep').textContent = ` • ${t('prepWeek')} ${formatFull(cs)}–${formatFull(ce)}`;
      if(isToday) card.querySelector('.audit-today-badge').textContent = t('abToday').toUpperCase();
      else card.querySelector('.audit-when').textContent = daysLeft === 1 ? t('abTomorrow') : t('inDays').replace('{n}', daysLeft);
      wrap.appendChild(card);
    });
  }
  // ---------- Tabs: Today / Batch / Report / Menu ----------
  let currentTab = 'today';
  function showTab(tab){
    if(tab === 'report'){ openReportProblem(); return; }
    if(tab === 'menu'){ renderWeatherStatusNote(); openSheet('#settingsSheet'); return; }
    currentTab = tab;
    $('#mtTodayPage').hidden = true;
    $('#dashboardWrap').hidden = tab !== 'today';
    $('#batchPage').hidden = tab !== 'batch';
    $('#guidePage').hidden = tab !== 'guide';
    document.querySelectorAll('#vTabbar button').forEach(b=> b.classList.toggle('active', b.dataset.tab === tab));
    if(tab === 'batch') renderBatchPage();
    if(tab === 'guide'){ guideView = { v: 'home' }; renderGuidePage(); }
    window.scrollTo(0, 0);
  }
  function batchDayLeft(b, todayKey){ return Math.max(0, Math.round((toDateObj(b.end) - toDateObj(todayKey)) / 86400000)); }
  // ---------- Batch page: per shed — age, birds placed, clean-out. Nothing else. ----------
  // Birds placed come from the manager's batch (sheds[].birds). Cluckwise doesn't count losses.
  try{ CWStore.keys().filter(k=> k.startsWith('crew-pw-')).forEach(k=> CWStore.removeItem(k)); }catch(e){}
  const fmtInt = n => Math.round(n).toLocaleString();
  let viewerBatchSel = null;
  function renderBatchPage(){
    const wrap = $('#batchPageBody'); if(!wrap) return;
    const todayKey = dateKey(new Date());
    // Multi-age farms: more than one batch can be running — a switch picks which one to show
    const running = batches.filter(x=> x.start && x.end && todayKey >= x.start && todayKey <= x.end).sort((x,y)=> x.start.localeCompare(y.start));
    const b = running.find(x=> x.number === viewerBatchSel) || running[running.length - 1];
    wrap.innerHTML = '';
    if(running.length > 1){
      const sw = document.createElement('div'); sw.className = 'bp-switch'; sw.setAttribute('role', 'group');
      running.forEach(x=>{
        const btn = document.createElement('button'); btn.type = 'button';
        btn.className = 'bp-sw' + (x === b ? ' on' : '');
        btn.setAttribute('aria-pressed', String(x === b));
        btn.textContent = `#${x.number} · ${t('bpDayN').replace('{n}', Math.round((toDateObj(todayKey) - toDateObj(x.start)) / 86400000))}`;
        btn.addEventListener('click', ()=>{ viewerBatchSel = x.number; renderBatchPage(); });
        sw.appendChild(btn);
      });
      wrap.appendChild(sw);
    }
    if(!b){
      const next = batches.filter(x=> x.start && x.start > todayKey).sort((x,y)=> x.start.localeCompare(y.start))[0];
      const el = document.createElement('div'); el.className = 'bp-empty';
      el.innerHTML = '<span class="bp-empty-icon">🐣</span><span class="bp-e1"></span><br><b class="bp-e2"></b>';
      el.querySelector('.bp-e1').textContent = t('bpNone');
      if(next) el.querySelector('.bp-e2').textContent = t('bpNext').replace('{b}', next.number).replace('{d}', formatFull(next.start));
      wrap.appendChild(el);
      return;
    }
    const shedBirds = sh=> Number(sh.birds) > 0 ? Number(sh.birds) : null;
    const sheds = (b.sheds || []).filter(sh=> sh.placement).slice().sort((x,y)=> String(x.shed).localeCompare(String(y.shed), undefined, { numeric:true }));
    // Batch line: number and day — one compact strip, no big block
    const head = document.createElement('div'); head.className = 'bp-head';
    head.innerHTML = '<span class="dc-dot"></span><b class="bp-num"></b><span class="bp-hd"></span>';
    head.querySelector('.dc-dot').style.background = colorForBatchNumber(b.number);
    head.querySelector('.bp-num').textContent = `${t('batch')} #${b.number}`;
    head.querySelector('.bp-hd').textContent = t('bpDayN').replace('{n}', Math.round((toDateObj(todayKey) - toDateObj(b.start)) / 86400000));
    wrap.appendChild(head);
    if(!sheds.length){ const n = document.createElement('div'); n.className = 'bp-note'; n.textContent = t('bpNoBirds'); wrap.appendChild(n); return; }
    const tbl = document.createElement('div'); tbl.className = 'bp-table';
    tbl.innerHTML = `<div class="bp-tr bp-th"><span></span><span></span><span></span><span></span></div>`;
    const th = tbl.querySelectorAll('.bp-th span'); th[0].textContent = t('bpShed'); th[1].textContent = t('bpAge'); th[2].textContent = t('bpBirdsTotal'); th[3].textContent = t('bpCleanout');
    let total = 0, anyBirds = false;
    sheds.forEach(sh=>{
      const co = sh.cleanout || b.end;
      const done = todayKey > co, notYet = todayKey < sh.placement;
      const age = Math.round((toDateObj(todayKey) - toDateObj(sh.placement)) / 86400000);
      const coLeft = Math.round((toDateObj(co) - toDateObj(todayKey)) / 86400000);
      const n = done ? null : shedBirds(sh);
      if(n != null){ total += n; anyBirds = true; }
      const row = document.createElement('div'); row.className = 'bp-tr' + (done ? ' done' : '');
      row.innerHTML = '<span class="bp-s"></span><span class="bp-a"></span><span class="bp-n"></span><span class="bp-o"><b></b><small></small></span>';
      row.querySelector('.bp-s').textContent = sh.shed;
      row.querySelector('.bp-a').textContent = done ? '✓' : notYet ? '—' : `${t('day')} ${age}`;
      row.querySelector('.bp-n').textContent = n == null ? '—' : fmtInt(n);
      row.querySelector('.bp-o b').textContent = formatShort(co);
      row.querySelector('.bp-o small').textContent = done ? t('bpCleaned') : t('bpDaysLeft').replace('{n}', coLeft);
      tbl.appendChild(row);
    });
    if(anyBirds && sheds.length > 1){
      const row = document.createElement('div'); row.className = 'bp-tr bp-total';
      row.innerHTML = '<span></span><span></span><span class="bp-n"></span><span></span>';
      row.querySelector('.bp-n').textContent = fmtInt(total);
      tbl.appendChild(row);
    }
    wrap.appendChild(tbl);
  }
  // ---------- Farm guide (shared by CluckWise and the Viewer) ----------
  // Starting values follow general Ross 308 broiler guidance; the manager can edit
  // them in CluckWise Settings (saved in settings.guide and synced to the Viewer).
  const GUIDE_DEFAULTS = {
    temp: [[0,30],[3,28],[6,27],[9,26],[12,25],[15,24],[18,23],[21,22],[24,21],[27,20]],
    rh:   [[0,'60–70'],[7,'50–70']],
    dark: [[0,1],[7,6]]
  };
  const GUIDE_TEXT = {
    en: {
      g_title:'Farm guide', g_now:'Right now', g_day:'Day {n}', g_noBatch:'No batch running — showing day {n}. Use − / + to look at any age.',
      g_drink_t:'Drinker line', g_drink_0:"Nipple at the chicks' eye level. Chicks drink with the head slightly up.",
      g_drink_1:'Nipple just above the head. Birds reach up a little to drink, feet flat.',
      g_drink_2:'Raise the line as birds grow: birds stretch up to drink, feet flat on the litter — never on tip-toes or crouching.',
      g_feed_t:'Feeder pans', g_feed_0:'Pans down on the litter, flooded with feed. Extra feed on paper near the drinkers.',
      g_feed_1:"Lip of the pan level with the birds' backs. Raise the line as they grow.",
      g_temp_t:'Shed temperature', g_temp_v:'Target {t} °C', g_rh:'Humidity {rh} %',
      g_light_t:'Lighting', g_light_v:'{d} h dark each day', g_light_n:'Keep the dark hours in one block.',
      g_checks:'Quick checks',
      g_good_t:'Birds comfortable', g_good_s:'Spread evenly, eating, drinking and resting.', g_good_a:'All good — keep checking every walk.',
      g_hot_t:'Too hot', g_hot_s:'Panting, wings held out, birds along the walls or under the drinkers.', g_hot_a:'More air: raise ventilation or tunnel mode. Check water is flowing. Tell the manager.',
      g_cold_t:'Too cold', g_cold_s:'Huddling in groups, loud chirping, birds not eating.', g_cold_a:'Check heaters and the set point. Close drafts. Tell the manager.',
      g_litter_t:'Litter check', g_litter_s:'Squeeze a handful: it should stick together, then break apart.', g_litter_a:'Stays in a wet ball → too wet: report it. Dusty → too dry.',
      g_ratio_t:'Water : feed', g_ratio_s:'Birds drink about 1.6–2 times what they eat.', g_ratio_a:'Big jump or drop in water use? Check for leaks, heat or sick birds — report it.',
      g_sick_t:'Sick bird signs', g_sick_s:'Dull, fluffed up, eyes closed, not moving, wet or coloured droppings.', g_sick_a:'Note the shed and spot, take a photo and send a Report.',
      g_bio_t:'Biosecurity at the door', g_bio_s:'Change boots, wash or sanitise hands, use the footbath, sign the log.', g_bio_a:'No visitors without the manager’s OK.',
      g_signs:'Signs', g_do:'What to do', g_note:'Targets set by your farm manager.'
    },
    es: {
      g_title:'Guía de granja', g_now:'Ahora mismo', g_day:'Día {n}', g_noBatch:'No hay lote activo — mostrando el día {n}. Usa − / + para ver cualquier edad.',
      g_drink_t:'Línea de bebederos', g_drink_0:'Niple a la altura de los ojos de los pollitos. Beben con la cabeza un poco hacia arriba.',
      g_drink_1:'Niple justo encima de la cabeza. Las aves se estiran un poco para beber, con los pies planos.',
      g_drink_2:'Sube la línea a medida que crecen: se estiran para beber con los pies planos — nunca de puntillas ni agachadas.',
      g_feed_t:'Comederos', g_feed_0:'Platos en la cama, llenos de alimento. Alimento extra en papel cerca de los bebederos.',
      g_feed_1:'El borde del plato a la altura del lomo de las aves. Súbelos a medida que crecen.',
      g_temp_t:'Temperatura del galpón', g_temp_v:'Objetivo {t} °C', g_rh:'Humedad {rh} %',
      g_light_t:'Iluminación', g_light_v:'{d} h de oscuridad al día', g_light_n:'Mantén las horas de oscuridad en un solo bloque.',
      g_checks:'Revisiones rápidas',
      g_good_t:'Aves cómodas', g_good_s:'Repartidas, comiendo, bebiendo y descansando.', g_good_a:'Todo bien — sigue revisando en cada recorrido.',
      g_hot_t:'Demasiado calor', g_hot_s:'Jadeo, alas abiertas, aves en las paredes o bajo los bebederos.', g_hot_a:'Más aire: sube la ventilación o modo túnel. Revisa que corra el agua. Avisa al encargado.',
      g_cold_t:'Demasiado frío', g_cold_s:'Amontonadas, piando fuerte, sin comer.', g_cold_a:'Revisa calefactores y la temperatura fijada. Cierra corrientes. Avisa al encargado.',
      g_litter_t:'Revisión de cama', g_litter_s:'Aprieta un puñado: debe quedar unido y luego deshacerse.', g_litter_a:'Si queda una bola mojada → muy húmeda: repórtalo. Polvorienta → muy seca.',
      g_ratio_t:'Agua : alimento', g_ratio_s:'Las aves beben unas 1,6–2 veces lo que comen.', g_ratio_a:'¿Cambio grande en el consumo de agua? Busca fugas, calor o aves enfermas — repórtalo.',
      g_sick_t:'Señales de ave enferma', g_sick_s:'Decaída, plumas erizadas, ojos cerrados, quieta, heces húmedas o de color.', g_sick_a:'Anota el galpón y el lugar, toma una foto y envía un Reporte.',
      g_bio_t:'Bioseguridad en la puerta', g_bio_s:'Cambia de botas, lava o desinfecta las manos, usa el pediluvio, firma el registro.', g_bio_a:'Sin visitas sin permiso del encargado.',
      g_signs:'Señales', g_do:'Qué hacer', g_note:'Objetivos fijados por el encargado.'
    },
    tl: {
      g_title:'Gabay sa bukid', g_now:'Ngayon', g_day:'Araw {n}', g_noBatch:'Walang tumatakbong batch — ipinapakita ang araw {n}. Gamitin ang − / + para sa ibang edad.',
      g_drink_t:'Linya ng inuman', g_drink_0:'Nipple ay kapantay ng mata ng sisiw. Umiinom ang sisiw nang bahagyang nakatingala.',
      g_drink_1:'Nipple ay bahagyang nasa itaas ng ulo. Bahagyang tumitingala ang ibon, patag ang paa.',
      g_drink_2:'Itaas ang linya habang lumalaki: tumitingala ang ibon para uminom, patag ang paa — hindi nakatingkayad o nakayuko.',
      g_feed_t:'Pakainan', g_feed_0:'Nakababa ang pan sa sapin, puno ng pakain. Dagdag na pakain sa papel malapit sa inuman.',
      g_feed_1:'Ang gilid ng pan ay kapantay ng likod ng ibon. Itaas habang lumalaki.',
      g_temp_t:'Temperatura ng kulungan', g_temp_v:'Target {t} °C', g_rh:'Halumigmig {rh} %',
      g_light_t:'Ilaw', g_light_v:'{d} oras na dilim bawat araw', g_light_n:'Isang tuloy-tuloy na bloke ang dilim.',
      g_checks:'Mabilisang tsek',
      g_good_t:'Komportable ang ibon', g_good_s:'Pantay ang kalat, kumakain, umiinom at nagpapahinga.', g_good_a:'Ayos — patuloy na tumingin sa bawat ikot.',
      g_hot_t:'Masyadong mainit', g_hot_s:'Humihingal, nakabuka ang pakpak, nasa pader o ilalim ng inuman.', g_hot_a:'Dagdag hangin: taasan ang bentilasyon o tunnel. Tingnan kung umaagos ang tubig. Sabihan ang manager.',
      g_cold_t:'Masyadong malamig', g_cold_s:'Nagkukumpulan, malakas ang huni, hindi kumakain.', g_cold_a:'Tingnan ang heater at setting. Isara ang hangin na pumapasok. Sabihan ang manager.',
      g_litter_t:'Tsek ng sapin', g_litter_s:'Pisilin ang isang dakot: dumidikit muna, saka nabubuhaghag.', g_litter_a:'Kung basang bola → sobrang basa: i-report. Kung maalikabok → sobrang tuyo.',
      g_ratio_t:'Tubig : pakain', g_ratio_s:'Umiinom ang ibon ng mga 1.6–2 beses ng kinakain nito.', g_ratio_a:'Biglang taas o baba ng tubig? Tingnan ang tagas, init o may sakit — i-report.',
      g_sick_t:'Senyales ng may sakit', g_sick_s:'Matamlay, nakabuhaghag ang balahibo, nakapikit, hindi gumagalaw, basa o may kulay ang dumi.', g_sick_a:'Tandaan ang kulungan at lugar, kumuha ng litrato at mag-Report.',
      g_bio_t:'Biosecurity sa pinto', g_bio_s:'Magpalit ng bota, maghugas o mag-sanitize ng kamay, gamitin ang footbath, pumirma sa log.', g_bio_a:'Walang bisita nang walang pahintulot ng manager.',
      g_signs:'Senyales', g_do:'Gagawin', g_note:'Mga target na itinakda ng manager.'
    },
    id: {
      g_title:'Panduan kandang', g_now:'Saat ini', g_day:'Hari {n}', g_noBatch:'Tidak ada batch berjalan — menampilkan hari {n}. Pakai − / + untuk umur lain.',
      g_drink_t:'Jalur minum', g_drink_0:'Nipple setinggi mata anak ayam. Anak ayam minum dengan kepala sedikit mendongak.',
      g_drink_1:'Nipple sedikit di atas kepala. Ayam sedikit menjulur untuk minum, kaki rata.',
      g_drink_2:'Naikkan jalur seiring pertumbuhan: ayam menjulur ke atas untuk minum, kaki rata di litter — jangan berjinjit atau menunduk.',
      g_feed_t:'Tempat pakan', g_feed_0:'Piring pakan di litter, penuh pakan. Pakan tambahan di kertas dekat tempat minum.',
      g_feed_1:'Bibir piring setinggi punggung ayam. Naikkan seiring pertumbuhan.',
      g_temp_t:'Suhu kandang', g_temp_v:'Target {t} °C', g_rh:'Kelembapan {rh} %',
      g_light_t:'Pencahayaan', g_light_v:'{d} jam gelap per hari', g_light_n:'Jam gelap dalam satu blok.',
      g_checks:'Cek cepat',
      g_good_t:'Ayam nyaman', g_good_s:'Tersebar rata, makan, minum dan istirahat.', g_good_a:'Bagus — terus cek setiap keliling.',
      g_hot_t:'Terlalu panas', g_hot_s:'Terengah-engah, sayap terbuka, ayam di dinding atau di bawah tempat minum.', g_hot_a:'Tambah udara: naikkan ventilasi atau mode tunnel. Cek air mengalir. Beri tahu manajer.',
      g_cold_t:'Terlalu dingin', g_cold_s:'Bergerombol, berciap keras, tidak makan.', g_cold_a:'Cek pemanas dan setelan suhu. Tutup angin masuk. Beri tahu manajer.',
      g_litter_t:'Cek litter', g_litter_s:'Remas segenggam: menyatu sebentar lalu terurai.', g_litter_a:'Tetap bola basah → terlalu basah: laporkan. Berdebu → terlalu kering.',
      g_ratio_t:'Air : pakan', g_ratio_s:'Ayam minum sekitar 1,6–2 kali dari yang dimakan.', g_ratio_a:'Pemakaian air naik/turun tajam? Cek bocor, panas atau ayam sakit — laporkan.',
      g_sick_t:'Tanda ayam sakit', g_sick_s:'Lesu, bulu mengembang, mata tertutup, diam, kotoran basah atau berwarna.', g_sick_a:'Catat kandang dan lokasinya, ambil foto dan kirim Laporan.',
      g_bio_t:'Biosekuriti di pintu', g_bio_s:'Ganti sepatu bot, cuci atau sanitasi tangan, pakai footbath, isi buku tamu.', g_bio_a:'Tidak ada tamu tanpa izin manajer.',
      g_signs:'Tanda', g_do:'Yang dilakukan', g_note:'Target ditetapkan oleh manajer kandang.'
    }
  };
  // Ross 308 standards cards (2026-10-17)
  Object.assign(GUIDE_TEXT.en, { g_std:'Ross 308 standard · day {n}', g_wt_t:'Target weight', g_wt_u:'per bird', g_wt_gain:'+{g} g a day', g_wt_at:'Day {d}: {kg} kg',
    g_fd_t:'Feed per bird', g_fd_u:'per bird a day', g_fd_sofar:'Eaten so far: {kg} kg', g_fd_next:'Next 7 days · grams per bird',
    g_wa_t:'Water per bird', g_wa_u:'per bird a day', g_wa_r:'About {r}× the feed — up to double on hot days.', g_wa_sh:'Shed', g_wa_b:'Birds placed', g_wa_l:'Litres a day', g_wa_all:'All sheds',
    g_wa_none:'Add the birds placed in each shed (Settings › Farm & staff › the batch) to see litres per shed.', g_wa_pl:'Worked out from birds placed. Real use is a little lower as birds are lost.', g_std_note:'Ross 308 as-hatched standard. Your flock can sit a little above or below it.' });
  Object.assign(GUIDE_TEXT.es, { g_std:'Estándar Ross 308 · día {n}', g_wt_t:'Peso objetivo', g_wt_u:'por ave', g_wt_gain:'+{g} g al día', g_wt_at:'Día {d}: {kg} kg',
    g_fd_t:'Alimento por ave', g_fd_u:'por ave al día', g_fd_sofar:'Comido hasta hoy: {kg} kg', g_fd_next:'Próximos 7 días · gramos por ave',
    g_wa_t:'Agua por ave', g_wa_u:'por ave al día', g_wa_r:'Unas {r} veces el alimento — hasta el doble en días calurosos.', g_wa_sh:'Galpón', g_wa_b:'Aves al inicio', g_wa_l:'Litros al día', g_wa_all:'Todos',
    g_wa_none:'Anota las aves al inicio de cada galpón (en el lote) para ver los litros por galpón.', g_wa_pl:'Según las aves al inicio. El consumo real es algo menor al perder aves.', g_std_note:'Estándar Ross 308 mixto. Tu lote puede estar un poco por encima o por debajo.' });
  Object.assign(GUIDE_TEXT.tl, { g_std:'Pamantayan ng Ross 308 · araw {n}', g_wt_t:'Target na timbang', g_wt_u:'bawat ibon', g_wt_gain:'+{g} g bawat araw', g_wt_at:'Araw {d}: {kg} kg',
    g_fd_t:'Pakain bawat ibon', g_fd_u:'bawat ibon bawat araw', g_fd_sofar:'Nakain na: {kg} kg', g_fd_next:'Susunod na 7 araw · gramo bawat ibon',
    g_wa_t:'Tubig bawat ibon', g_wa_u:'bawat ibon bawat araw', g_wa_r:'Mga {r} beses ng pakain — hanggang doble kapag mainit.', g_wa_sh:'Kulungan', g_wa_b:'Ibong inilagay', g_wa_l:'Litro bawat araw', g_wa_all:'Lahat',
    g_wa_none:'Ilagay ang bilang ng ibong inilagay sa bawat kulungan (sa batch) para makita ang litro bawat kulungan.', g_wa_pl:'Batay sa ibong inilagay. Medyo mas mababa ang totoo habang may namamatay.', g_std_note:'Pamantayan ng Ross 308 (halo). Puwedeng bahagyang mas mataas o mababa ang inyong ibon.' });
  Object.assign(GUIDE_TEXT.id, { g_std:'Standar Ross 308 · hari {n}', g_wt_t:'Target bobot', g_wt_u:'per ekor', g_wt_gain:'+{g} g per hari', g_wt_at:'Hari {d}: {kg} kg',
    g_fd_t:'Pakan per ekor', g_fd_u:'per ekor per hari', g_fd_sofar:'Sudah dimakan: {kg} kg', g_fd_next:'7 hari ke depan · gram per ekor',
    g_wa_t:'Air per ekor', g_wa_u:'per ekor per hari', g_wa_r:'Sekitar {r}× pakan — bisa dua kali lipat saat panas.', g_wa_sh:'Kandang', g_wa_b:'Ayam masuk', g_wa_l:'Liter per hari', g_wa_all:'Semua',
    g_wa_none:'Isi jumlah ayam masuk di setiap kandang (di batch) untuk melihat liter per kandang.', g_wa_pl:'Dari jumlah ayam masuk. Pemakaian nyata sedikit lebih rendah karena ada yang mati.', g_std_note:'Standar Ross 308 campuran. Ayam Anda bisa sedikit di atas atau di bawahnya.' });
  function guideT(lang, key, vars){
    const s = (GUIDE_TEXT[lang] && GUIDE_TEXT[lang][key]) || GUIDE_TEXT.en[key] || key;
    return Object.keys(vars || {}).reduce((str, k)=> str.split('{' + k + '}').join(vars[k]), s);
  }
  function guideCfg(c){
    const ok = a => Array.isArray(a) && a.length && a.every(r=> Array.isArray(r) && r.length === 2 && isFinite(+r[0]));
    c = c || {};
    return { temp: ok(c.temp) ? c.temp : GUIDE_DEFAULTS.temp, rh: ok(c.rh) ? c.rh : GUIDE_DEFAULTS.rh, dark: ok(c.dark) ? c.dark : GUIDE_DEFAULTS.dark,
      text: (c.text && typeof c.text === 'object') ? c.text : {}, hidden: Array.isArray(c.hidden) ? c.hidden : [], custom: Array.isArray(c.custom) ? c.custom.filter(x=> x && x.id) : [] };
  }
  // value for an age from rows [[fromAge, value], ...] (the last row at or below the age)
  function guideAt(rows, age){
    let v = rows[0][1];
    rows.slice().sort((a,b)=> a[0]-b[0]).forEach(r=>{ if(age >= +r[0]) v = r[1]; });
    return v;
  }
  function guideEsc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, c=> ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])); }
  // Ross 308 standards (as-hatched, 2022 objectives): daily body weight (g) from the 44 g
  // day-old chick, and daily feed per bird (g) from the same table (2026-11-04; the old app forecasts keep their own
  // table in js/constants.js). Water ≈ 1.8 × feed at 21 °C.
  const GUIDE_ROSS_G = [44,62,81,102,125,151,181,213,249,288,330,376,425,477,533,592,655,720,789,860,935,1012,1092,1174,1258,1345,1434,1524,1616,1710,1805,1901,1999,2097,2196,2296,2396,2496,2597,2697,2798,2898,2998,3097,3197,3295,3393,3490,3586,3681,3776,3869,3961,4052,4142,4230,4318];
  const GUIDE_ROSS_FEED = [0,12,16,20,24,27,31,35,39,44,48,52,57,62,67,72,77,83,88,94,100,105,111,117,122,128,134,139,145,150,156,161,166,171,176,180,185,189,193,197,201,204,207,211,213,216,219,221,223,225,227,229,230,231,233,233,234,234,234,234,234];
  const GUIDE_WATER_RATIO = 1.8;
  function guideRossKg(age){
    const a = Math.max(0, Math.min(56, age)), d = Math.floor(a), n = Math.min(56, d + 1);
    return (GUIDE_ROSS_G[d] + (a - d) * (GUIDE_ROSS_G[n] - GUIDE_ROSS_G[d])) / 1000;
  }
  function guideFeedG(age){ return age <= 0 ? 0 : GUIDE_ROSS_FEED[Math.min(60, Math.floor(age))]; }
  function guideWaterMl(age){ return Math.round(guideFeedG(age) * GUIDE_WATER_RATIO); }
  function guideFeedSoFarKg(age){ let s = 0; for(let d = 1; d <= Math.min(60, age); d++) s += GUIDE_ROSS_FEED[d]; return s / 1000; }

  // ---- Drawings: a little shed scene for each card (fixed colours, readable in both themes) ----
  const G_DEFS = `<defs><linearGradient id="gg-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F4EFE4"/><stop offset="1" stop-color="#E9E0CD"/></linearGradient>
    <linearGradient id="gg-pipe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C3CDD8"/><stop offset=".45" stop-color="#8E9DAE"/><stop offset="1" stop-color="#5F6E80"/></linearGradient>
    <radialGradient id="gg-chick" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#FFE27A"/><stop offset="1" stop-color="#F2BC2A"/></radialGradient>
    <radialGradient id="gg-hen" cx=".45" cy=".3" r=".75"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#EDE4D1"/></radialGradient>
    <linearGradient id="gg-pan" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E05A3A"/><stop offset="1" stop-color="#A93A22"/></linearGradient></defs>`;
  const gRnd = (i, m)=> ((Math.sin(i * 12.9898 + m * 78.233) * 43758.5453) % 1 + 1) % 1;
  function gScene(w, h, ground, inner){
    let lit = '';
    for(let i = 0; i < 26; i++) lit += `<circle cx="${(gRnd(i, 1) * w).toFixed(1)}" cy="${(ground + 3 + gRnd(i, 2) * (h - ground - 5)).toFixed(1)}" r="${(0.8 + gRnd(i, 3) * 1.1).toFixed(1)}" fill="#A8834F" opacity=".55"/>`;
    return `<svg viewBox="0 0 ${w} ${h}" class="g-svg" aria-hidden="true">${G_DEFS}<rect width="${w}" height="${h}" fill="url(#gg-wall)"/><rect y="${ground}" width="${w}" height="${h - ground}" fill="#D7B988"/><rect y="${ground}" width="${w}" height="2" fill="#BE9A62"/>${lit}${inner}</svg>`;
  }
  // A chick (side view, facing right). x,y = feet on the ground; s = size.
  function gChick(x, y, s){
    return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-4 -7v7M4 -7v7M-8 0h7M1 0h7" stroke="#E07B22" stroke-width="1.8" stroke-linecap="round"/>
      <ellipse cx="0" cy="-16" rx="14" ry="11.5" fill="url(#gg-chick)"/><path d="M-9 -18q7-6 14 1q-7 6-14-1z" fill="#E8B21F"/>
      <circle cx="10" cy="-29" r="9" fill="url(#gg-chick)"/><circle cx="13.5" cy="-31" r="1.7" fill="#1E1A14"/><circle cx="14" cy="-31.6" r=".5" fill="#fff"/><path d="M18 -30.5l6.5 1.8-6.5 2.2z" fill="#E07B22"/></g>`;
  }
  // A grown broiler (side view, facing right). hy = head height above the feet (66 normal, 86 stretched up).
  function gBird(x, y, s, hy){
    hy = hy || 66; const hx = hy > 70 ? 28 : 26;
    return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-7 -22v19M6 -22v19" stroke="#E07B22" stroke-width="3.6" stroke-linecap="round"/><path d="M-14 -2h11M-1 -2h12" stroke="#E07B22" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M12 -46L${hx - 2} ${-hy + 4}" stroke="#CDBB97" stroke-width="17" stroke-linecap="round"/><path d="M12 -46L${hx - 2} ${-hy + 4}" stroke="#F8F3E8" stroke-width="14.6" stroke-linecap="round"/>
      <path d="M-27 -44q-14-12-8-28q10 6 16 20z" fill="#F7F2E6" stroke="#CDBB97" stroke-width="1.2"/>
      <ellipse cx="-2" cy="-40" rx="30" ry="21" fill="url(#gg-hen)" stroke="#CDBB97" stroke-width="1.2"/>
      <path d="M-20 -43q15-11 31 0q-11 14-31 0z" fill="#EAE0CA" stroke="#CDBB97" stroke-width="1"/>
      <circle cx="${hx}" cy="${-hy}" r="9.5" fill="#FBF8F1" stroke="#CDBB97" stroke-width="1.2"/>
      <path d="M${hx - 7} ${-hy - 6}q1-8 5-3q2-8 5-2q4-6 5 3z" fill="#D9442B"/><ellipse cx="${hx + 6}" cy="${-hy + 10}" rx="2.6" ry="4.2" fill="#D9442B"/>
      <circle cx="${hx + 3.5}" cy="${-hy - 1}" r="1.9" fill="#1E1A14"/><circle cx="${hx + 4.1}" cy="${-hy - 1.7}" r=".6" fill="#fff"/><path d="M${hx + 8.5} ${-hy - 2.5}l8 2.4-8 3z" fill="#E8A13A"/></g>`;
  }
  // Nipple drinker hanging from the line: tip at (x, tipY); cup under it from 4 days on.
  function gNipple(x, pipeY, tipY, cup){
    return `<rect x="${x - 2.5}" y="${pipeY + 4}" width="5" height="${tipY - pipeY - 8}" fill="#6F7E90"/><path d="M${x - 5} ${tipY - 6}h10l-2 6h-6z" fill="#4C5B6C"/>
      <path d="M${x} ${tipY + 1}q-3 4 0 6q3-2 0-6z" fill="#3A8DDE"/>${cup ? `<path d="M${x - 9} ${tipY + 2}h18l-4 6h-10z" fill="#C9D3DE" stroke="#8E9DAE" stroke-width=".8"/>` : ''}`;
  }
  function gPipe(w, y){ return `<path d="M30 0V${y}M${w - 30} 0V${y}" stroke="#9AA6B3" stroke-width="1.2"/><rect x="0" y="${y - 5}" width="${w}" height="10" rx="5" fill="url(#gg-pipe)"/>`; }
  function gLevel(x1, x2, y){ return `<path d="M${x1} ${y}H${x2}" stroke="#2F7FD0" stroke-width="1.4" stroke-dasharray="4 3"/><path d="M${x2 - 5} ${y - 4}l5 4-5 4" fill="none" stroke="#2F7FD0" stroke-width="1.4"/>`; }
  function guideDrinkerSvg(stage){
    const W = 200, H = 130, G = 118;
    if(stage === 0){ const tip = 79; return gScene(W, H, G, gPipe(W, tip - 22) + gNipple(122, tip - 22, tip, false) + gChick(92, G, 1.25) + gChick(40, G, 1.05) + gLevel(130, 196, tip)); }
    if(stage === 1){ const tip = 52; return gScene(W, H, G, gPipe(W, tip - 24) + gNipple(130, tip - 24, tip, true) + gBird(100, G, 0.82) + gChick(34, G, 0.95) + gLevel(142, 196, tip)); }
    const tip = 24; return gScene(W, H, G, gPipe(W, tip - 14) + gNipple(137, tip - 14, tip, true) + gBird(94, G, 1.02, 86) + gLevel(149, 196, tip));
  }
  function gPellets(cx, y, w, n){ let p = ''; for(let i = 0; i < n; i++) p += `<circle cx="${(cx - w / 2 + gRnd(i, 9) * w).toFixed(1)}" cy="${(y - gRnd(i, 4) * 4).toFixed(1)}" r="1.6" fill="${i % 3 ? '#B9863A' : '#9C6C28'}"/>`; return p; }
  function guideFeederSvg(stage){
    const W = 200, H = 130, G = 118;
    if(stage === 0){
      return gScene(W, H, G, `<path d="M8 ${G + 1}l14-9h64l-10 9z" fill="#FBFBF7" stroke="#D8D2C2"/>${gPellets(44, G - 2, 50, 22)}
        <path d="M112 ${G}l6-13h56l6 13z" fill="url(#gg-pan)"/><path d="M118 ${G - 13}q28-7 56 0" fill="#C9933F"/>${gPellets(146, G - 14, 46, 14)}
        ${gChick(66, G, 0.9)}${gChick(100, G, 1)}${gChick(30, G - 1, 0.8)}`);
    }
    const lip = 57;   // pan lip level with the bird's back
    return gScene(W, H, G, `<path d="M140 0V${lip - 26}" stroke="#9AA6B3" stroke-width="1.4"/><rect x="132" y="${lip - 26}" width="16" height="24" rx="3" fill="#B7C1CC" stroke="#8E9DAE"/>
      <path d="M112 ${lip + 12}l7-12h42l7 12z" fill="url(#gg-pan)"/><path d="M119 ${lip}q21-6 42 0" fill="#C9933F"/>${gPellets(140, lip, 38, 12)}<path d="M124 ${lip}v12M140 ${lip}v12M156 ${lip}v12" stroke="#7E2A18" stroke-width="1.2"/>
      ${gBird(70, G, 1)}${gLevel(4, 110, lip)}`);
  }
  // Thermometer filled to the target (scale 15–35 °C) and a 24-hour clock with the dark block.
  function guideThermoSvg(t){
    const f = Math.max(0, Math.min(1, (Number(t) - 15) / 20)), top = 10, bot = 74, y = bot - f * (bot - top);
    let ticks = ''; for(let i = 0; i <= 4; i++){ const ty = bot - i * (bot - top) / 4; ticks += `<path d="M32 ${ty.toFixed(1)}h6" stroke="#9AA6B3" stroke-width="1.2"/>`; }
    return `<svg viewBox="0 0 44 100" class="g-mini" aria-hidden="true"><rect x="12" y="4" width="16" height="78" rx="8" fill="#F4F1EA" stroke="#C9C2B2"/>${ticks}
      <rect x="16.5" y="${y.toFixed(1)}" width="7" height="${(86 - y).toFixed(1)}" rx="3.5" fill="#E2552F"/><circle cx="20" cy="86" r="11" fill="#E2552F" stroke="#C9C2B2"/><circle cx="17" cy="83" r="3" fill="#F08A6C"/></svg>`;
  }
  function guideClockSvg(dark){
    const d = Math.max(0, Math.min(24, Number(dark) || 0)), r = 30, C = 2 * Math.PI * r, dl = C * d / 24;
    return `<svg viewBox="0 0 80 80" class="g-mini" aria-hidden="true"><circle cx="40" cy="40" r="${r}" fill="none" stroke="#F5C842" stroke-width="11"/>
      <circle cx="40" cy="40" r="${r}" fill="none" stroke="#4A5AA8" stroke-width="11" stroke-dasharray="${dl.toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 40 40)"/>
      <path d="M46 31a10 10 0 1 0 0 18a8 8 0 1 1 0-18z" fill="#4A5AA8"/>${[0, 6, 12, 18].map(hr=>{ const a = hr / 24 * 2 * Math.PI; return `<circle cx="${(40 + 20.5 * Math.sin(a)).toFixed(1)}" cy="${(40 - 20.5 * Math.cos(a)).toFixed(1)}" r="1.2" fill="#9AA6B3"/>`; }).join('')}</svg>`;
  }
  // Floor plan seen from above: birds spread out / huddled / along the walls.
  function guideSpreadSvg(kind){
    const W = 220, H = 96; let birds = '', extra = '';
    const bird = (x, y, a)=> `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(0)})"><ellipse rx="5.4" ry="4" fill="#FBF8F1" stroke="#BFAF8E" stroke-width=".7"/><circle cx="5" cy="0" r="2.1" fill="#FBF8F1" stroke="#BFAF8E" stroke-width=".6"/><path d="M4.4 -1.4h1.6" stroke="#D9442B" stroke-width="1.1" stroke-linecap="round"/></g>`;
    for(let i = 0; i < 44; i++){
      let x, y;
      if(kind === 'good'){ x = 14 + gRnd(i, 1) * (W - 28); y = 12 + gRnd(i, 2) * (H - 24); }
      else if(kind === 'cold'){ const g = i % 3, cx = [62, 128, 172][g], cy = [40, 58, 32][g]; const a = gRnd(i, 3) * 6.28, rr = Math.sqrt(gRnd(i, 4)) * 15; x = cx + Math.cos(a) * rr; y = cy + Math.sin(a) * rr * .8; }
      else { const side = i % 4; x = side === 0 ? 12 + gRnd(i, 5) * 8 : side === 1 ? W - 12 - gRnd(i, 5) * 8 : 14 + gRnd(i, 6) * (W - 28); y = side >= 2 ? (side === 2 ? 30 + gRnd(i, 7) * 6 : 62 + gRnd(i, 7) * 6) : 12 + gRnd(i, 8) * (H - 24); }
      birds += bird(x, y, gRnd(i, 11) * 360);
    }
    if(kind === 'hot') extra = [60, 110, 160].map(x=> `<path d="M${x} 82q4-5 0-10t0-10" fill="none" stroke="#E2552F" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>`).join('');
    if(kind === 'cold') extra = `<path d="M196 72l6-3-4 5 6-2" fill="none" stroke="#2F7FD0" stroke-width="1.5"/><path d="M18 20l3 3m0-3l-3 3M24 74l3 3m0-3l-3 3" stroke="#2F7FD0" stroke-width="1.3"/>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="g-svg g-spread" aria-hidden="true"><rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="8" fill="#E5D3AE" stroke="#A88B5C" stroke-width="2"/>
      <path d="M10 33H${W - 10}M10 65H${W - 10}" stroke="#7FA6CF" stroke-width="2.2" stroke-dasharray="1 7" stroke-linecap="round"/><path d="M10 49H${W - 10}" stroke="#C0563A" stroke-width="2.2" stroke-dasharray="1 11" stroke-linecap="round"/>${birds}${extra}</svg>`;
  }
  // Ross weight curve 0–56 days with today's point.
  function guideWeightSvg(age){
    const W = 320, H = 150, x0 = 34, x1 = W - 10, y0 = H - 22, y1 = 10, X = d=> x0 + d / 56 * (x1 - x0), Y = kg=> y0 - kg / 4.5 * (y0 - y1);
    let path = '', area = '';
    for(let d = 0; d <= 56; d++){ path += (d ? 'L' : 'M') + X(d).toFixed(1) + ' ' + Y(guideRossKg(d)).toFixed(1); }
    area = path + `L${X(56).toFixed(1)} ${y0}L${X(0).toFixed(1)} ${y0}z`;
    const a = Math.min(56, age), ax = X(a), ay = Y(guideRossKg(a));
    let grid = '';
    [1, 2, 3, 4].forEach(k=> grid += `<path d="M${x0} ${Y(k).toFixed(1)}H${x1}" stroke="currentColor" opacity=".12"/><text x="${x0 - 6}" y="${(Y(k) + 3.5).toFixed(1)}" text-anchor="end" class="g-ax">${k}</text>`);
    [0, 7, 14, 21, 28, 35, 42, 49, 56].forEach(d=> grid += `<text x="${X(d).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="g-ax">${d}</text>`);
    return `<svg viewBox="0 0 ${W} ${H}" class="g-chart" aria-hidden="true"><text x="${x0 - 6}" y="9" text-anchor="end" class="g-ax">kg</text>${grid}
      <path d="${area}" fill="#F0A21A" opacity=".14"/><path d="${path}" fill="none" stroke="#E08A12" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M${ax.toFixed(1)} ${y0}V${ay.toFixed(1)}" stroke="currentColor" opacity=".45" stroke-dasharray="3 3"/><circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="5.5" fill="#E08A12" stroke="#fff" stroke-width="2"/></svg>`;
  }
  // Feed per bird: the next 7 days as bars, today first.
  function guideFeedBarsSvg(age){
    const W = 320, H = 110, n = 7, gap = 8, bw = (W - gap * (n - 1)) / n, top = 18, base = H - 20;
    const vals = Array.from({ length: n }, (_, i)=> guideFeedG(age + i)), mx = Math.max(...vals) * 1.08;
    return `<svg viewBox="0 0 ${W} ${H}" class="g-chart" aria-hidden="true">${vals.map((v, i)=>{
      const x = i * (bw + gap), h = Math.max(2, v / mx * (base - top)), y = base - h;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${i ? '#D8B26A' : '#E08A12'}" opacity="${i ? .55 : 1}"/>
        <text x="${(x + bw / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" class="g-ax${i ? '' : ' g-ax-b'}">${v}</text><text x="${(x + bw / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle" class="g-ax${i ? '' : ' g-ax-b'}">${age + i}</text>`;
    }).join('')}</svg>`;
  }
  function guideDropSvg(ml){
    const f = Math.max(.12, Math.min(1, ml / 430)), top = 8, bot = 88, y = bot - f * (bot - top);
    return `<svg viewBox="0 0 64 96" class="g-mini" aria-hidden="true"><defs><clipPath id="gg-drop"><path d="M32 6C22 26 10 40 10 60a22 22 0 0 0 44 0C54 40 42 26 32 6z"/></clipPath></defs>
      <path d="M32 6C22 26 10 40 10 60a22 22 0 0 0 44 0C54 40 42 26 32 6z" fill="#E6F0FB" stroke="#9CC0E8" stroke-width="1.5"/>
      <rect x="0" y="${y.toFixed(1)}" width="64" height="96" fill="#3A8DDE" clip-path="url(#gg-drop)"/><path d="M20 58q0-10 6-18" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".6" fill="none"/></svg>`;
  }
  // The whole guide for one age. lang picks the language; cfg = settings.guide (or defaults).
  // Text the manager typed (cfg.text) is shown as typed; otherwise the built-in, translated text.
  // opts.edit = the manager's edit mode in CluckWise (text boxes, show/hide, own cards).
  // opts.sheds = [{ name, birds, age }] for the water totals (age = that shed's age on this guide day).
  const GUIDE_CHECKS = [['good','✅','good'],['hot','🥵','hot'],['cold','🥶','cold'],['litter','🤲'],['ratio','💧'],['sick','🤒'],['bio','🧼']];
  function guideStdHtml(age, T, sheds){
    const n = v=> Math.round(v).toLocaleString();
    const kg = guideRossKg(age), gain = Math.round((guideRossKg(age + 1) - kg) * 1000);
    const next = [Math.floor(age / 7) * 7 + 7, Math.floor(age / 7) * 7 + 14].filter(d=> d <= 56);
    const feed = guideFeedG(age), ml = guideWaterMl(age);
    const rows = (sheds || []).filter(s=> s && s.birds > 0);
    let tot = 0;
    const tr = rows.map(s=>{ const l = s.age > 0 ? s.birds * guideWaterMl(s.age) / 1000 : 0; tot += l;
      return `<tr><td>${guideEsc(s.name)}</td><td>${n(s.birds)}</td><td>${l ? n(l) : '—'}</td></tr>`; }).join('');
    const table = rows.length
      ? `<table class="g-tbl"><thead><tr><th>${guideEsc(T('g_wa_sh'))}</th><th>${guideEsc(T('g_wa_b'))}</th><th>${guideEsc(T('g_wa_l'))}</th></tr></thead><tbody>${tr}</tbody>${rows.length > 1 ? `<tfoot><tr><td>${guideEsc(T('g_wa_all'))}</td><td>${n(rows.reduce((a, s)=> a + s.birds, 0))}</td><td>${n(tot)}</td></tr></tfoot>` : ''}</table><p class="g-hint g-hint-in">${guideEsc(T('g_wa_pl'))}</p>`
      : `<p class="g-hint g-hint-in">${guideEsc(T('g_wa_none'))}</p>`;
    return `<div class="g-sec">${guideEsc(T('g_std', { n: age }))}</div>
    <div class="g-std">
      <div class="g-card g-wide g-wt"><div class="g-card-h">${guideEsc(T('g_wt_t'))}</div>
        <div class="g-stat"><div class="g-big">${kg.toFixed(2)}<small>kg</small></div><div class="g-sub">${guideEsc(T('g_wt_u'))}<br><b>${guideEsc(T('g_wt_gain', { g: gain }))}</b></div></div>
        ${guideWeightSvg(age)}
        ${next.length ? `<div class="g-chips">${next.map(d=> `<span>${guideEsc(T('g_wt_at', { d, kg: guideRossKg(d).toFixed(2) }))}</span>`).join('')}</div>` : ''}</div>
      <div class="g-card g-wide g-fd"><div class="g-card-h">${guideEsc(T('g_fd_t'))}</div>
        <div class="g-stat"><div class="g-big">${feed}<small>g</small></div><div class="g-sub">${guideEsc(T('g_fd_u'))}<br><b>${guideEsc(T('g_fd_sofar', { kg: guideFeedSoFarKg(age).toFixed(2) }))}</b></div></div>
        <div class="g-cap">${guideEsc(T('g_fd_next'))}</div>${guideFeedBarsSvg(age)}</div>
      <div class="g-card g-wide g-wa"><div class="g-card-h">${guideEsc(T('g_wa_t'))}</div>
        <div class="g-stat">${guideDropSvg(ml)}<div class="g-big">${ml}<small>ml</small></div><div class="g-sub">${guideEsc(T('g_wa_u'))}<br><b>${guideEsc(T('g_wa_r', { r: GUIDE_WATER_RATIO }))}</b></div></div>
        ${table}</div>
    </div>
    <p class="g-note">${guideEsc(T('g_std_note'))}</p>`;
  }
  function guideHtml(age, cfg, lang, opts){
    opts = opts || {};
    const c = guideCfg(cfg), E = !!opts.edit;
    const T = (k, v)=> guideT(lang, k, v);
    const X = (k)=> { const own = c.text[k.replace(/^g_/, '')]; return (own && String(own).trim()) ? String(own) : T(k); };
    const box = (k, rows)=> `<textarea class="g-edit" rows="${rows || 3}" data-gkey="${k.replace(/^g_/, '')}" placeholder="${guideEsc(guideT('en', k))}">${guideEsc(c.text[k.replace(/^g_/, '')] || '')}</textarea>`;
    const say = (k, rows)=> E ? box(k, rows) : guideEsc(X(k));
    const stage = age <= 3 ? 0 : age <= 14 ? 1 : 2;
    const temp = window.CWGuide2 ? CWGuide2.t1(CWGuide2.tempAt(c.temp, age)) : guideAt(c.temp, age), rh = guideAt(c.rh, age), dark = guideAt(c.dark, age);
    const card = (cls, title, svg, body)=> `<div class="g-card ${cls}"><div class="g-card-h">${title}</div>${svg || ''}<div class="g-card-b">${body}</div></div>`;
    const check = ([k, icon, sp])=>{
      const hidden = c.hidden.includes(k);
      if(hidden && !E) return '';
      const svg = sp ? guideSpreadSvg(sp) : '';
      if(E) return `<details class="g-check g-editing${hidden ? ' g-hidden' : ''}" open><summary><span class="g-ic">${icon}</span><input class="g-edit g-edit-t" data-gkey="${k}_t" value="${guideEsc(c.text[k + '_t'] || '')}" placeholder="${guideEsc(guideT('en', 'g_' + k + '_t'))}"><label class="g-show"><input type="checkbox" data-ghide="${k}"${hidden ? '' : ' checked'}> Show</label></summary>${svg}<p><b>${guideEsc(T('g_signs'))}:</b></p>${box('g_' + k + '_s', 2)}<p><b>${guideEsc(T('g_do'))}:</b></p>${box('g_' + k + '_a', 2)}</details>`;
      return `<details class="g-check"><summary><span class="g-ic">${icon}</span><span>${guideEsc(X('g_' + k + '_t'))}</span></summary>${svg}<p><b>${guideEsc(T('g_signs'))}:</b> ${guideEsc(X('g_' + k + '_s'))}</p><p><b>${guideEsc(T('g_do'))}:</b> ${guideEsc(X('g_' + k + '_a'))}</p></details>`;
    };
    const own = (o)=> E
      ? `<div class="g-check g-own g-editing"><div class="g-own-row"><input class="g-edit g-own-ic" data-gc="${guideEsc(o.id)}:icon" value="${guideEsc(o.icon || '')}" placeholder="📌" maxlength="4"><input class="g-edit g-edit-t" data-gc="${guideEsc(o.id)}:title" value="${guideEsc(o.title || '')}" placeholder="Card title, e.g. Tunnel mode steps"><button type="button" class="g-own-del" data-gc-del="${guideEsc(o.id)}" aria-label="Delete card">✕</button></div><textarea class="g-edit" rows="4" data-gc="${guideEsc(o.id)}:body" placeholder="What workers should know or do…">${guideEsc(o.body || '')}</textarea></div>`
      : (o.title || o.body) ? `<details class="g-check"><summary><span class="g-ic">${guideEsc(o.icon || '📌')}</span><span>${guideEsc(o.title || '')}</span></summary><p class="g-own-body">${guideEsc(o.body || '')}</p></details>` : '';
    let h = `<div class="g-head"><div><div class="g-eyebrow">${guideEsc(T('g_now'))}</div><div class="g-age">${guideEsc(T('g_day', { n: age }))}</div></div>
      <div class="g-step"><button type="button" data-g-age="-1" aria-label="Previous day">−</button><button type="button" data-g-age="1" aria-label="Next day">+</button></div></div>`;
    if(E) h += `<p class="g-hint g-edit-hint">Editing for workers. Leave a box empty to use the built-in text (translated for each worker). Text you type is shown as typed. Drinker and feeder text changes with age — use − / + to edit the other stages.</p>`;
    else if(opts.noBatch) h += `<p class="g-hint">${guideEsc(T('g_noBatch', { n: age }))}</p>`;
    h += `<div class="g-grid">
      ${card('g-drink', guideEsc(T('g_drink_t')), guideDrinkerSvg(stage), say('g_drink_' + stage))}
      ${card('g-feed', guideEsc(T('g_feed_t')), guideFeederSvg(stage === 0 ? 0 : 1), say(stage === 0 ? 'g_feed_0' : 'g_feed_1'))}
      ${card('g-temp', guideEsc(T('g_temp_t')), `<div class="g-stat">${guideThermoSvg(temp)}<div class="g-big">${guideEsc(String(temp))}<small>°C</small></div></div>`, guideEsc(T('g_rh', { rh })))}
      ${card('g-light', guideEsc(T('g_light_t')), `<div class="g-stat">${guideClockSvg(dark)}<div class="g-big">${guideEsc(String(dark))}<small>h</small></div></div>`, guideEsc(T('g_light_v', { d: dark })) + '<br>' + say('g_light_n', 2))}
    </div>
    <p class="g-note">${guideEsc(T('g_note'))}</p>
    ${guideStdHtml(age, T, opts.sheds)}
    <div class="g-sec">${guideEsc(T('g_checks'))}</div>
    <div class="g-checks">${GUIDE_CHECKS.map(check).join('')}${c.custom.map(own).join('')}</div>`;
    if(E) h += `<button type="button" class="g-add-card" data-gc-add>＋ Add your own card</button>`;
    return h;
  }
  // Sheds of a running batch for the water table: birds now (copied from the old app) and each
  // shed's age on the guide day (sheds placed on different days keep their own age).
  function guideSheds(b, gAge){
    if(!b) return [];
    const td = dateKey(new Date()), days = (a, z)=> Math.round((toDateObj(z) - toDateObj(a)) / 86400000), bAge = days(b.start, td);
    return (b.sheds || []).filter(sh=> sh.placement && td <= (sh.cleanout || b.end)).map(sh=>{
      return { name: String(sh.shed), birds: Number(sh.birds) || 0, age: gAge + days(sh.placement, td) - bAge };   // birds placed
    }).filter(s=> s.birds > 0).sort((x, y)=> x.name.localeCompare(y.name, undefined, { numeric:true }));
  }

  let guideAge = null;
  function currentBatchAge(){
    const td = dateKey(new Date());
    const b = batches.filter(x=> x.start && x.end && td >= x.start && td <= x.end).sort((x,y)=> y.start.localeCompare(x.start))[0];
    return b ? Math.max(0, Math.round((toDateObj(td) - toDateObj(b.start)) / 86400000)) : null;
  }
  // Guide per shed (2026-11-03, cluckwise/guide2.js): home = shed tiles + quick checks; each shed shows its own age
  let guideView = { v: 'home' };
  function guideOpts(){
    const lang = settings.lang || 'en', c = guideCfg(syncedDisplay.guide);
    const T = (k, v)=> guideT(lang, k, v);
    return { lang, view: guideView, cfg: c, at: guideAt, kg: guideRossKg, feedG: guideFeedG, waterMl: guideWaterMl, T,
      X: k=> { const own = c.text[k.replace(/^g_/, '')]; return (own && String(own).trim()) ? String(own) : T(k); },
      checks: GUIDE_CHECKS, spread: guideSpreadSvg, report: true,
      dateLabel: dk=> toDateObj(dk).toLocaleDateString(undefined, { weekday:'short', day:'numeric', month:'short' }),
      sheds: window.CWGuide2 ? CWGuide2.shedList(batches, dateKey(new Date())) : [] };
  }
  function renderGuidePage(){
    const box = $('#guideBody'); if(!box) return;
    const cur = currentBatchAge();
    if(guideAge == null) guideAge = cur == null ? 21 : cur;
    if(!window.CWGuide2){
      const td = dateKey(new Date());
      const rb = batches.filter(x=> x.start && x.end && td >= x.start && td <= x.end).sort((x,y)=> y.start.localeCompare(x.start))[0];
      box.innerHTML = guideHtml(guideAge, syncedDisplay.guide, settings.lang || 'en', { noBatch: cur == null, sheds: guideSheds(rb, guideAge) });
      return;
    }
    guideView.age = guideAge;
    box.innerHTML = CWGuide2.html(guideOpts());
  }
  function guideGo(view){ guideView = view; renderGuidePage(); window.scrollTo(0, 0); }
  document.addEventListener('click', (e)=>{
    const old = e.target.closest('#guideBody [data-g-age]');
    if(old){ guideAge = Math.max(0, Math.min(70, (guideAge || 0) + Number(old.dataset.gAge))); renderGuidePage(); return; }
    const dy = e.target.closest('#guideBody [data-g2-day]');
    if(dy && guideView.v === 'shed' && window.CWGuide2){ const n = Number(dy.dataset.g2Day), sh = CWGuide2.shedList(batches, dateKey(new Date())).find(s=> s.n === guideView.shed);
      if(sh) guideView.off = CWGuide2.dayOff(sh, n ? (guideView.off || 0) + n : 0); renderGuidePage(); return; }
    const b = e.target.closest('#guideBody [data-g2-shed], #guideBody [data-g2-check], #guideBody [data-g2-back], #guideBody [data-g2-report]'); if(!b) return;
    if(b.dataset.g2Shed != null) guideGo({ v: 'shed', shed: Number(b.dataset.g2Shed) });
    else if(b.dataset.g2Check != null) guideGo({ v: 'check', check: b.dataset.g2Check });
    else if(b.hasAttribute('data-g2-back')) guideGo({ v: 'home' });
    else if(b.hasAttribute('data-g2-report')){ const r = document.querySelector('.v-tabbar [data-tab="report"]'); if(r) r.click(); }
  });

  // ---------- Issues (in the Menu): workers see reports and how they were fixed ----------
  let issFilter = 'mine';
  const ISS_SEEN_KEY = 'crew-issues-seen';
  async function pullViewerReports(){
    const rn = reportsFarmName(); if(!rn) return;
    try{
      const res = await fetch(`${WORKER_URL}/?farm=${encodeURIComponent(rn)}`);
      if(!res.ok) return;
      const j = await res.json();
      const d = (j && j.data) || {};
      const server = Array.isArray(d) ? d : (d.reports || []);
      const pendingIds = new Set(loadPendingReports().map(r=> r.id));
      reports = server.concat(loadPendingReports().filter(r=> !server.some(x=> x.id === r.id)));
      if(pendingIds.size === 0 && !server.length) reports = [];
      reapplyQueuedReports();
      updateIssuesBadge();
      if($('#issuesSheet').classList.contains('open')) renderIssues();
      if(mcOpen()) renderMaintPage(); else renderList();
    }catch(e){}
  }
  function myName(){ const me = loadMember(); return (me && me.name ? me.name : '').trim().toLowerCase(); }
  function myReports(){ const n = myName(); return n ? reports.filter(r=> (r.createdBy || '').trim().toLowerCase() === n) : []; }
  function issuesSig(){ return myReports().map(r=> r.id + ':' + (r.status || 'Open')).sort().join('|'); }
  function updateIssuesBadge(){
    let seen = null; try{ seen = CWStore.getItem(ISS_SEEN_KEY); }catch(e){}
    const sig = issuesSig();
    if(seen === null){ try{ CWStore.setItem(ISS_SEEN_KEY, sig); }catch(e){} seen = sig; }
    const changed = sig !== seen && myReports().length > 0;
    const md = $('#menuDot'), idt = $('#issuesDot');
    if(md) md.hidden = !changed;
    if(idt) idt.hidden = !changed;
    const open = reports.filter(r=> r.status !== 'Resolved').length;
    const sub = $('#issuesBtnSub'); if(sub) sub.textContent = open ? t('issOpenN').replace('{n}', open) : t('issNone');
    const tt = $('#issuesBtnTitle'); if(tt) tt.textContent = t('issTitle');
  }
  function renderIssues(){
    const list = $('#issuesList'); if(!list) return;
    document.querySelectorAll('#issSeg button').forEach(b=> b.classList.toggle('active', b.dataset.iss === issFilter));
    let rows = (issFilter === 'mine' ? myReports() : reports).slice();
    const rank = r=> r.status === 'Resolved' ? 2 : (r.urgent ? 0 : 1);
    rows.sort((a,b)=> rank(a) - rank(b) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    list.innerHTML = '';
    if(!rows.length){ const n = document.createElement('div'); n.className = 'empty-note'; n.textContent = issFilter === 'mine' ? t('issNoneMine') : t('issNone'); list.appendChild(n); return; }
    rows.slice(0, 60).forEach(r=>{
      const st = r.status === 'Resolved' ? 'res' : r.status === 'In Progress' ? 'prog' : 'open';
      const el = document.createElement('div'); el.className = 'iss-card iss-' + st + (r.urgent && st !== 'res' ? ' iss-urgent' : '');
      el.innerHTML = '<div class="iss-top"><span class="iss-type"></span><span class="iss-pill"></span></div><div class="iss-sub"></div><div class="iss-fix" hidden></div>';
      el.querySelector('.iss-type').textContent = (r.urgent && st !== 'res' ? '🔴 ' : '') + (r.problemType || 'Report');
      el.querySelector('.iss-pill').textContent = st === 'res' ? t('issResolved') : st === 'prog' ? t('issProgress') : t('issOpen');
      const when = r.createdAt ? new Date(r.createdAt).toLocaleDateString(undefined, { day:'numeric', month:'short' }) : '';
      el.querySelector('.iss-sub').textContent = [r.shed ? `${t('bpShed')} ${r.shed}` : (r.location || ''), r.createdBy, when].filter(Boolean).join(' · ');
      if(st === 'res' && r.resolutionNotes){ const fx = el.querySelector('.iss-fix'); fx.hidden = false; fx.textContent = '✓ ' + t('issFixed') + ': ' + r.resolutionNotes; }
      list.appendChild(el);
    });
  }
  function openIssues(){
    closeOverlays();
    try{ CWStore.setItem(ISS_SEEN_KEY, issuesSig()); }catch(e){}
    updateIssuesBadge();
    renderIssues();
    openSheet('#issuesSheet');
    pullViewerReports();
  }
  $('#openIssuesBtn').addEventListener('click', openIssues);
  $('#closeIssues').addEventListener('click', closeOverlays);
  $('#issSeg').addEventListener('click', (e)=>{ const b = e.target.closest('button'); if(!b) return; issFilter = b.dataset.iss; renderIssues(); });
  document.querySelectorAll('#vTabbar button').forEach(b=> b.addEventListener('click', ()=> showTab(b.dataset.tab)));

  // ---------- Maintenance for today: opened from the "Check maintenance for today" task ----------
  function isMaintCheck(tk){ const n = (tk && tk.name) || ''; return /maint/i.test(n) && /check|review|list/i.test(n); }
  // the maintenance list only shows while there is repair work (2026-10-25)
  function crewShows(tk){ return !(tk.status !== 'done' && isMaintCheck(tk) && typeof repairJobs === 'function' && !repairJobs().length); }
  // Maintenance tasks: the manager ticked "Maintenance", or the task was made from a report.
  // They live on the Maintenance page, not in the main Today list.
  // Maintenance v2: jobs are reports In progress on the Maintenance board (no task, no date);
  // report tasks are ordinary tasks again, shown with the report photo.
  function isMaintTask(tk){ return false; }
  function rpHasTask(r){ return !!(r && r.linkedTaskId && tasks.some(x=> x.id === r.linkedTaskId)); }
  function repairJobs(){
    return reports.filter(r=> r.status === 'In Progress' && !rpHasTask(r))
      .sort((a, b)=> (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0) || String(a.startedAt || a.createdAt || '').localeCompare(String(b.startedAt || b.createdAt || '')));
  }
  function repairsFixedOn(key){ return reports.filter(r=> r.status === 'Resolved' && r.route === 'repair' && !rpHasTask(r) && r.resolvedAt && dateKey(new Date(r.resolvedAt)) === key); }
  function reportPhotos(r){
    let photos = r ? (r.photoUrls || []).filter(Boolean) : [];
    if(r && !photos.length && String(r.createdAt || '') >= '2026-10-03') photos = [reportPhotoUrl(r.id)];
    return photos;
  }
  function maintTasksFor(key){ return tasks.filter(tk=> tk.date === key && isMaintTask(tk)).sort(taskCmp); }
  function reportForTask(tk){ return reports.find(r=> r.id === tk.linkedReportId || r.linkedTaskId === tk.id) || null; }
  function maintCounts(key){
    const left = repairJobs().length, done = repairsFixedOn(key || agendaDayKey()).length;
    return { total: left + done, done, left };
  }
  let mcTaskId = null, mcDay = null, mcShowDone = false;
  function mcOpen(){ return !$('#mtTodayPage').hidden; }
  function openMaintPage(taskId){
    mcTaskId = taskId || null;
    const tk = taskId ? tasks.find(x=> x.id === taskId) : null;
    mcDay = (tk && tk.date) || agendaDayKey();
    closeOverlays();
    $('#dashboardWrap').hidden = true; $('#batchPage').hidden = true; $('#guidePage').hidden = true;
    $('#mtTodayPage').hidden = false;
    try{ if(!(history.state && history.state.mcPage)) history.pushState({ mcPage: 1 }, ''); }catch(e){}
    renderMaintPage();
    window.scrollTo(0, 0);
    pullViewerReports();
  }
  function closeMaintPage(fromPop){
    if(!mcOpen()) return;
    $('#mtTodayPage').hidden = true; closeMaintPhoto();
    if(!fromPop){ try{ if(history.state && history.state.mcPage) history.back(); }catch(e){} }
    showTab('today');
  }
  window.addEventListener('popstate', ()=>{ if(mcOpen()) closeMaintPage(true); });
  var MC_WRENCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>';
  function repairCard(r){
    const done = r.status === 'Resolved';
    const el = document.createElement('div');
    el.className = 'mtt-card' + (done ? ' res' : '') + (r.urgent && !done ? ' urgent' : '');
    el.dataset.id = r.id;
    const photos = reportPhotos(r);
    el.innerHTML = `<button type="button" class="mtt-ph${photos.length ? '' : ' nophoto'}">${MC_WRENCH}</button><div class="mtt-body"><div class="mtt-type"></div><div class="mtt-place" hidden></div><div class="mtt-notes" hidden></div><div class="mtt-who" hidden></div></div><button class="mtt-fixbtn${done ? ' undo' : ''}" type="button"></button>`;
    const ph = el.querySelector('.mtt-ph');
    if(photos.length){
      ph.setAttribute('aria-label', 'View photo');
      const img = document.createElement('img'); img.alt = ''; img.loading = 'lazy'; img.src = photos[0];
      img.addEventListener('error', ()=>{ img.remove(); ph.classList.add('nophoto'); });
      ph.prepend(img);
      if(photos.length > 1){ const n = document.createElement('span'); n.className = 'mtt-ph-n'; n.textContent = photos.length; ph.appendChild(n); }
      ph.addEventListener('click', ()=>{ if(!ph.classList.contains('nophoto')) openMaintPhoto(photos[0]); });
    } else { ph.disabled = true; ph.setAttribute('aria-hidden', 'true'); }
    el.querySelector('.mtt-type').textContent = (r.urgent && !done ? '🔥 ' : '') + (String(r.problemType || '').replace(/^Other\s*—\s*/i, '').trim() || t('mcJob'));
    const place = [r.shed ? `${t('bpShed')} ${r.shed}` : '', r.location || ''].filter(Boolean).join(' · ');
    if(place){ const pl = el.querySelector('.mtt-place'); pl.hidden = false; pl.textContent = place; }
    const noteText = r.managerNotes || r.notes || '';
    if(noteText){ const nn = el.querySelector('.mtt-notes'); nn.hidden = false; nn.textContent = noteText; }
    const w = el.querySelector('.mtt-who');
    if(done && r.resolvedBy){ w.hidden = false; w.textContent = '✓ ' + r.resolvedBy; }
    else if(r.assignee){ w.hidden = false; w.innerHTML = buildAssigneeNamesHtml([r.assignee]); }
    const btn = el.querySelector('.mtt-fixbtn');
    btn.textContent = done ? t('mcUndo') : t('mcFixedBtn');
    btn.disabled = done && !r.fixedInViewer;
    btn.addEventListener('click', ()=>{
      if(!ghPath){ showToast(t('connectToSave'), true); return; }
      setRepairFixed(r.id, !done);
    });
    return el;
  }
  function renderMaintPage(){
    if(!mcOpen()) return;
    const day = mcDay || agendaDayKey();
    const tk = mcTaskId ? tasks.find(x=> x.id === mcTaskId) : null;
    $('#mttBackLbl').textContent = t('mcBack');
    const todayK = dateKey(new Date());
    $('#mttTitle').textContent = t('mcTitleDay');
    // The due date lives on the check card: due today, due on its day, or overdue
    let due = '';
    if(tk && tk.status !== 'done' && tk.date){
      const dl = toDateObj(tk.date).toLocaleDateString(undefined, { weekday:'short', day:'numeric', month:'short' });
      due = tk.date === todayK ? t('mcDueToday') : tk.date < todayK ? t('mcOverdue').replace('{d}', dl) : t('mcDueOn').replace('{d}', dl);
    }
    const sub = $('#mttSub');
    sub.innerHTML = (due ? `<span class="mtt-due${tk.date < todayK ? ' late' : ''}">${escapeHtml(due)}</span> ` : '') + escapeHtml(t('mcSub'));
    const note = $('#mttNote'); note.hidden = !(tk && tk.notes); if(tk && tk.notes) note.textContent = '📝 ' + tk.notes;
    const open = repairJobs(), done = repairsFixedOn(todayK);
    const list = open.concat(done);
    $('#mttStats').innerHTML = `<div class="mtt-stat fix"><b>${open.length}</b><span>${escapeHtml(t('mcLeft'))}</span></div><div class="mtt-stat ok"><b>${done.length}</b><span>${escapeHtml(t('mcDoneN'))}</span></div>`;
    const box = $('#mttList'); box.innerHTML = '';
    if(!list.length){ const e = document.createElement('div'); e.className = 'mtt-empty none'; e.textContent = t('mcEmpty'); box.appendChild(e); }
    else if(!open.length){ const e = document.createElement('div'); e.className = 'mtt-empty'; e.textContent = '✓ ' + t('mcAllDone'); box.appendChild(e); }
    open.forEach(x=> box.appendChild(repairCard(x)));
    if(done.length){
      const tog = document.createElement('button'); tog.type = 'button'; tog.className = 'mtt-fixed-tog';
      tog.setAttribute('aria-expanded', String(mcShowDone));
      tog.textContent = `✓ ${t('doneCount').replace('{n}', done.length)} ${mcShowDone ? '▴' : '▾'}`;
      tog.addEventListener('click', ()=>{ mcShowDone = !mcShowDone; renderMaintPage(); });
      box.appendChild(tog);
      if(mcShowDone) done.forEach(x=> box.appendChild(repairCard(x)));
    }
  }
  $('#mttBack').addEventListener('click', ()=> closeMaintPage());
  function openMaintPhoto(url){ const v = $('#mttPhotoView'); v.querySelector('img').src = url; v.hidden = false; }
  function closeMaintPhoto(){ const v = $('#mttPhotoView'); if(v && !v.hidden){ v.hidden = true; v.querySelector('img').removeAttribute('src'); } }
  $('#mttPhotoView').addEventListener('click', closeMaintPhoto);
  document.addEventListener('keydown', (e)=>{ if(e.key === 'Escape') closeMaintPhoto(); });

  // Feed off before the catch: the days come from the manager's production app (settings.feedOff)
  const FO_IC_ALERT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>';
  const FO_IC_OK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m8 12.5 2.8 2.8L16.5 9"/></svg>';
  const FO_IC_CAL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>';
  function foShedsLabel(ids){
    const s = ids.slice().sort((a,b)=> a - b), N = '\u00a0';
    return s.length === 1 ? t('foShed') + N + s[0] : t('foSheds') + N + s.slice(0, -1).join(', ') + N + '&' + N + s[s.length - 1];
  }
  function foDayLabel(k){ return toDateObj(k).toLocaleDateString(undefined, { weekday:'short', day:'numeric', month:'short' }); }
  function renderFeedOff(){
    const box = $('#foCrew'); if(!box) return;
    const days = (syncedDisplay && syncedDisplay.feedOff) || [];
    const today = dateKey(new Date()), tomorrow = addDaysStr(today, 1);
    const ev = days.find(e=> e.date === today && Array.isArray(e.sheds) && e.sheds.length);
    const tm = days.find(e=> e.date === tomorrow && Array.isArray(e.sheds) && e.sheds.length);
    let h = '';
    if(ev && ev.done){
      const at = ev.at ? new Date(ev.at).toLocaleTimeString(undefined, { hour:'numeric', minute:'2-digit', hour12:true }) : '';
      h = `<div class="fo-ok">${FO_IC_OK}<span><b>${escapeHtml(t('foDone').replace('{s}', foShedsLabel(ev.sheds)))}</b>${ev.by ? ' · ' + escapeHtml(t('foBy').replace('{by}', ev.by)) : ''}${at ? ' · ' + escapeHtml(at) : ''}</span></div>`;
    } else if(ev){
      const birds = ev.birds || {};
      h = `<section class="fo-ban" role="alert" aria-live="assertive">
        <div class="fo-top"><span class="fo-ic">${FO_IC_ALERT}</span><div><div class="fo-k">${escapeHtml(t('foK'))}</div><h3>${escapeHtml(t('foTitle').replace('{s}', foShedsLabel(ev.sheds)))}</h3></div></div>
        <p class="fo-say">${escapeHtml(t('foSay').replace('{d}', foDayLabel(ev.kill)))}</p>
        <div class="fo-sheds">${ev.sheds.slice().sort((a,b)=> a - b).map(id=> `<span>${escapeHtml(t('foShed'))} ${id}${birds[id] ? ' · ' + Number(birds[id]).toLocaleString() + ' ' + escapeHtml(t('foBirds')) : ''}</span>`).join('')}</div>
      </section>`;
    }
    if(!h && tm && !tm.done) h = `<div class="fo-pre">${FO_IC_CAL}<span><b>${escapeHtml(t('foTom').replace('{s}', foShedsLabel(tm.sheds)))}</b> · ${escapeHtml(t('foTomSub').replace('{d}', foDayLabel(tm.kill)))}</span></div>`;
    if(box.innerHTML !== h) box.innerHTML = h;
  }
  function renderAll(){
    renderFeedOff();
    renderHero();
    renderAuditBars();
    renderList();
    renderAudits();
    if(currentTab === 'batch') renderBatchPage();
    if(currentTab === 'guide') renderGuidePage();
    if(mcOpen()) renderMaintPage();
    updateIssuesBadge();
    updateOverdueBadge();
    renderSyncStatus();
    if(vsId) vsRender();
    if($('#overdueTransferModal').classList.contains('open')) renderOverdueList();
  }

  // ---------- Overlays / sheets ----------
  function openSheet(sel){ $(sel).classList.add('open'); $('#scrim').classList.add('show'); }
  function closeOverlays(){
    ['#settingsSheet','#overdueTransferModal','#reportProblemSheet','#wxSheet','#issuesSheet'].forEach(sel=>{
      const el = $(sel); if(el) el.classList.remove('open');
    });
    $('#scrim').classList.remove('show');
  }
  $('#scrim').addEventListener('click', closeOverlays);
  document.addEventListener('keydown', (e)=>{ if(e.key==='Escape') closeOverlays(); });
  $('#closeOverdueTransferModal').addEventListener('click', closeOverlays);
  $('#dismissOverdueTransfer').addEventListener('click', closeOverlays);
  $('#settingsBtn').addEventListener('click', ()=>{ renderWeatherStatusNote(); openSheet('#settingsSheet'); });
  $('#appVersion').textContent = 'Cluckwise Crew · version ' + APP_VERSION;
  $('#overdueBtn').addEventListener('click', openOverdueModal);
  $('#closeSettings').addEventListener('click', closeOverlays);

  // ---------- Report Problem wiring ----------
  $('#reportProblemBtn').addEventListener('click', openReportProblem);
  $('#closeReportProblem').addEventListener('click', closeOverlays);
  $('#closeWxSheet').addEventListener('click', closeOverlays);
  $('#dcPrev').addEventListener('click', ()=> shiftAgendaDay(-1));
  $('#dcNext').addEventListener('click', ()=> shiftAgendaDay(1));
  $('#dcToday').addEventListener('click', ()=> goAgendaDay(dateKey(new Date())));
  $('#photoCapture').addEventListener('click', (e)=>{
    if(e.target.closest('#photoRetake')) return;
    if(pendingPhotoFile) return;
    $('#photoInput').click();
  });
  $('#photoInput').addEventListener('change', (e)=>{
    const file = e.target.files && e.target.files[0];
    if(file) handlePhotoSelected(file);
  });
  $('#photoRetake').addEventListener('click', (e)=>{
    e.stopPropagation();
    pendingPhotoFile = null;
    const preview = $('#photoPreview');
    preview.hidden = true; preview.removeAttribute('src');
    $('#photoCaptureEmpty').hidden = false;
    $('#photoRetake').hidden = true;
    $('#photoCapture').classList.remove('has-photo');
    $('#photoInput').value = '';
    updateSubmitState();
  });
  $('#typeGrid').addEventListener('click', (e)=>{
    const btn = e.target.closest('.type-btn');
    if(!btn) return;
    document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('selected'));
    if(selectedType === btn.dataset.type){
      selectedType = null;
    } else {
      selectedType = btn.dataset.type;
      btn.classList.add('selected');
    }
    const oi = $('#otherTypeInput'); oi.hidden = selectedType !== 'Other';
    if(!oi.hidden) oi.focus();
    updateSubmitState();
  });
  $('#shedInput').addEventListener('input', updateSubmitState);
  document.querySelectorAll('.loc-opt').forEach(b=> b.addEventListener('click', ()=>{ setReportLocMode(b.dataset.loc); (reportLocMode === 'shed' ? $('#shedInput') : $('#placeInput')).focus(); }));
  $('#placeChips').addEventListener('click', (e)=>{
    const c = e.target.closest('.loc-chip'); if(!c) return;
    $('#placeInput').value = c.dataset.place;
    renderPlaceChips(); updateSubmitState();
  });
  $('#placeInput').addEventListener('input', ()=>{ renderPlaceChips(); updateSubmitState(); });
  $('#notesInput').addEventListener('input', updateSubmitState);
  $('#otherTypeInput').addEventListener('input', updateSubmitState);
  document.querySelectorAll('.urg-seg .loc-opt').forEach(b=> b.addEventListener('click', ()=> setReportUrgent(b.dataset.urgent === '1')));
  $('#nameInput').addEventListener('input', updateSubmitState);
  $('#submitReportBtn').addEventListener('click', submitReportProblem);

  // ---------- Settings wiring ----------
  $('#setFontSize').addEventListener('change', (e)=>{ settings.fontSize=e.target.value; applySettings(); saveLocalPrefs(); });
  $('#setLanguage').addEventListener('change', (e)=>{ settings.lang=e.target.value; applySettings(); saveLocalPrefs(); updateGithubStatusUI(); renderAll(); });
  $('#connectGithubBtn').addEventListener('click', connectGithub);
  $('#joinStep1').addEventListener('submit', (e)=>{ e.preventDefault(); joinStep1(); });
  $('#joinStep2').addEventListener('submit', (e)=>{ e.preventDefault(); joinStep2(); });
  $('#joinBackBtn').addEventListener('click', ()=>{ joinPending = null; $('#joinStep2').hidden = true; $('#joinStep1').hidden = false; setJoinError(2, ''); });
  $('#joinSameBtn').addEventListener('click', ()=>{ if(joinPending) registerJoin(joinPending.name, 3); });
  $('#joinDiffBtn').addEventListener('click', joinDifferentPerson);
  $('#leaveFarmBtn').addEventListener('click', leaveFarm);
  $('#syncGithubBtn').addEventListener('click', ()=>{ if(!ghPath){ showToast(t('connectFirst'), true); return; } pullFromGithub(); });

  // ---------- Pull-to-refresh ----------
  function initPullToRefresh(containerEl, indicatorEl, onRefresh){
    if(!containerEl || !indicatorEl) return;
    const spinnerEl = indicatorEl.querySelector('.pr-spinner');
    let startY = 0, currentDist = 0, pulling = false, refreshing = false;
    const THRESHOLD = 64, MAX_PULL = 100;
    containerEl.addEventListener('touchstart', (e)=>{
      if(refreshing) return;
      // Only the page itself pulls to refresh — never a touch inside an open form, sheet or pop-up
      const inOverlay = e.target.closest && e.target.closest('.sheet, .modal, .join-overlay, .loading-overlay, .scrim');
      pulling = !inOverlay && !document.querySelector('.sheet.open, .modal.open') && window.scrollY <= 0;
      startY = e.touches[0].clientY;
    }, {passive:true});
    containerEl.addEventListener('touchmove', (e)=>{
      if(!pulling || refreshing) return;
      const dy = e.touches[0].clientY - startY;
      if(dy <= 0){ currentDist = 0; indicatorEl.style.transform = 'translateY(-60px)'; return; }
      e.preventDefault();
      currentDist = Math.min(dy * 0.5, MAX_PULL);
      indicatorEl.style.transform = `translateY(${currentDist - 60}px)`;
      spinnerEl.style.transform = `rotate(${currentDist * 4}deg)`;
      indicatorEl.classList.toggle('ready', currentDist >= THRESHOLD);
    }, {passive:false});
    containerEl.addEventListener('touchend', ()=>{
      if(!pulling || refreshing){ pulling = false; return; }
      pulling = false;
      if(currentDist >= THRESHOLD){
        refreshing = true;
        indicatorEl.classList.add('loading');
        indicatorEl.style.transform = 'translateY(0px)';
        Promise.resolve(onRefresh()).finally(()=>{
          setTimeout(()=>{ refreshing = false; indicatorEl.classList.remove('loading','ready'); indicatorEl.style.transform = 'translateY(-60px)'; }, 400);
        });
      } else {
        indicatorEl.style.transform = 'translateY(-60px)';
      }
      currentDist = 0;
    });
  }
  (function(){
    let sx = 0, sy = 0, st = 0, tracking = false;
    [$('#taskListSection'), $('#dayCard')].forEach(el=> el.addEventListener('touchstart', (e)=>{
      if(e.touches.length !== 1 || (el.id === 'taskListSection' && agendaFilter !== 'today')){ tracking = false; return; }
      if(e.target.closest('.audit-bar-body')){ tracking = false; return; }
      tracking = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now();
    }, { passive:true }));
    [$('#taskListSection'), $('#dayCard')].forEach(el=> el.addEventListener('touchend', (e)=>{
      if(!tracking) return;
      tracking = false;
      const tt = e.changedTouches[0];
      const dx = tt.clientX - sx, dy = tt.clientY - sy;
      if(Math.abs(dx) > 70 && Math.abs(dy) < 45 && Date.now() - st < 600) shiftAgendaDay(dx < 0 ? 1 : -1);
    }, { passive:true }));
  })();
  initPullToRefresh(document.body, $('#pullRefreshIndicator'), async ()=>{
    if(ghPath){ await pullFromGithub(); } else { showToast(t('connectFirst'), true); }
  });

  document.addEventListener('visibilitychange', ()=>{
    if(!ghPath) return;
    if(document.visibilityState === 'visible'){
      refreshWeather(false);
      pullFromGithub(true);
      flushPendingReports();
      if(pendingTicks.size) flushTicks();
    } else if(pendingTicks.size){
      flushTicks();
    }
  });
  window.addEventListener('online', ()=>{
    offlineNoticeShown = false;
    renderSyncStatus();
    flushPendingReports();
    if(pendingTicks.size) flushTicks();
  });
  window.addEventListener('offline', renderSyncStatus);
  window.addEventListener('focus', ()=>{ flushPendingReports(); if(pendingTicks.size) flushTicks(); });
  setInterval(()=> refreshWeather(false), 10 * 60 * 1000);
  setInterval(()=>{
    renderSyncStatus();
    if(ghPath && pendingTicks.size && !tickFlushInFlight && navigator.onLine) flushTicks();
  }, 30000);
  // Idle refresh (2026-10-28): while Crew is on screen and nobody is using it, check the farm file every minute
  // and apply it only when it changed — a phone left on Today shows a new task without being reopened
  let idleLastInput = 0;
  ['pointerdown','keydown','touchstart','wheel'].forEach(ev=> document.addEventListener(ev, ()=>{ idleLastInput = Date.now(); }, { capture:true, passive:true }));
  setInterval(()=>{
    if(document.visibilityState !== 'visible' || !ghPath || !navigator.onLine || Date.now() - idleLastInput < 20000) return;
    if(pendingTicks.size || tickFlushInFlight) return;
    const ae = document.activeElement; if(ae && (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || ae.isContentEditable)) return;
    if(document.querySelector('.sheet-overlay:not(.hidden), #vsSheet.open, .open[role="dialog"]')) return;
    pullFromGithub(true, true);
  }, 60000);
  $('#syncIndicator').addEventListener('click', ()=>{
    renderSyncStatus();
    showToast($('#syncLabel').textContent);
    if(pendingTicks.size) flushTicks();
  });

  $('#retryLoadBtn').addEventListener('click', async ()=>{
    hideLoadErrorOverlay();
    const ok = await initGithub();
    if(ok) renderAll();
  });
  $('#openSettingsFromErrorBtn').addEventListener('click', ()=>{
    hideLoadErrorOverlay();
    openSheet('#settingsSheet');
  });

  // ---------- Farm password: this phone's key (see ../js/farmkey.js) ----------
  function joinShowing(){ const o = $('#joinOverlay'); return !!(o && o.classList.contains('show')); }
  function askFarmPassword(kind){
    const me = loadMember();
    if(!me || !window.FarmKey || joinShowing()) return;
    FarmKey.prompt({ title: t('fkTitle'), text: t(kind === 'locked' ? 'fkLocked' : 'fkText'), label: t('fkLabel'), button: t('fkBtn'), later: kind === 'locked' ? null : t('fkLater'),
      onSubmit: async pw=>{
        const err = await FarmKey.signIn(me.farm, pw, me.name, me.id);
        if(err) return err;
        showToast(t('fkDone'));
        initGithub().then(ok=>{ if(ok) renderAll(); });
        flushTicks(); flushPendingReports();
        return null;
      } });
  }
  if(window.FarmKey) FarmKey.install({ server: WORKER_URL, urls: ()=> [WORKER_URL], farm: ()=> ghFarmName, role:'worker',
    text: k=> t({ wrong:'fkWrong', left:'fkLeft', left1:'fkLeft1', wait:'fkWait', wait1:'fkWait1', noSetup:'fkNoSetup', offline:'fkOffline' }[k]),
    onRefused: j=>{
      if(joinShowing()) return;
      if(j.noFarm){
        // The manager deleted the farm: check with the server, then back to Join with a note.
        FarmKey.info(ghFarmName).then(info=>{
          if(!info || info.setup){ askFarmPassword('locked'); return; }
          try{ FarmKey.set(ghFarmName, 'worker', null); }catch(e){}
          saveMember(null); ghPath = null; updateGithubStatusUI();
          showJoin('', t('farmGone'));
        });
        return;
      }
      if(j.signedOut){
        // Removed or signed out by the manager: join again (farm password and name).
        const me = loadMember();
        saveMember(null); ghPath = null; updateGithubStatusUI();
        showJoin(me ? me.farm : ghFarmName, t('fkOut'));
      } else askFarmPassword('locked');
    } });
  // Once a day: the farm now uses a password and this phone joined before that.
  async function checkFarmPassword(){
    const me = loadMember();
    if(!window.FarmKey || !me || !ghFarmName || FarmKey.get(ghFarmName, 'worker') || !navigator.onLine) return;
    const info = await FarmKey.info(ghFarmName);
    if(!info || !info.setup) return;
    const k = 'crew-fk-asked', today = dateKey(new Date());
    let asked = null; try{ asked = CWStore.getItem(k); CWStore.setItem(k, today); }catch(e){}
    if(info.locked || asked !== today) askFarmPassword(info.locked ? 'locked' : 'ask');
  }

  loadLocalPrefs();
  applySettings();
  (async ()=>{
    const ok = await initGithub();
    if(ok) renderAll();
    flushPendingReports();
    setTimeout(checkFarmPassword, 2500);
  })();
})();
