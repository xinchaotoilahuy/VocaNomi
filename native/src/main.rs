#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
mod model;
mod services;
mod update;
mod views;
use eframe::egui::{self as eg, *};
use model::*;
use serde_json::{Value, json};
use services::{Reply, call};
use std::{
    collections::{HashSet, VecDeque},
    path::PathBuf,
    process::Child,
    sync::{
        Arc,
        mpsc::{self, Receiver, Sender},
    },
    time::{Duration, Instant},
};

#[derive(PartialEq, Clone, Copy, Debug, Hash)]
enum Page {
    Home,
    Study,
    List,
    Quiz,
    Game,
    Chat,
    Class,
    Rank,
    Settings,
}
use Page::*;
const NAV: [(Page, &str); 9] = [
    (Home, "Hôm nay"),
    (Study, "Học thẻ"),
    (List, "Danh sách"),
    (Quiz, "Quiz"),
    (Game, "Game"),
    (Chat, "Trợ lý AI"),
    (Class, "Lớp học"),
    (Rank, "Xếp hạng"),
    (Settings, "Cài đặt"),
];
enum Event {
    Art(String, Option<ColorImage>),
    Sync(String, Marks, Result<Marks, String>),
    Login(String, Reply),
    Response(&'static str, Reply),
    Download(Result<PathBuf, String>),
    Installing(Result<(), String>),
    Percent(u64),
}
#[derive(Default)]
struct Session {
    token: String,
    uid: String,
    name: String,
    teacher: bool,
    classes: Value,
    rank: Value,
    period: usize,
    room: String,
    rank_code: String,
}
#[derive(Default)]
struct Exercise {
    mode: Option<Mode>,
    qs: Vec<Question>,
    at: usize,
    selected: Option<usize>,
    wrong: Vec<usize>,
    score: usize,
    typed: String,
    end: Option<Instant>,
    listen: bool,
}
struct App {
    catalog: Arc<Catalog>,
    course: usize,
    unit: usize,
    page: Page,
    state: State,
    save_path: PathBuf,
    pos: usize,
    reveal: bool,
    filter: usize,
    search: String,
    ex: Exercise,
    voice: Option<Child>,
    tx: Sender<Event>,
    rx: Receiver<Event>,
    progress: String,
    notice: String,
    session: Session,
    login: String,
    password: String,
    busy: HashSet<&'static str>,
    sync_after: Option<Instant>,
    chat: Vec<Value>,
    prompt: String,
    update: Value,
    update_text: String,
    downloaded: Option<PathBuf>,
    images: VecDeque<(String, Option<TextureHandle>)>,
    pending: HashSet<String>,
    logo: TextureHandle,
    icons: Vec<TextureHandle>,
    help: bool,
    settings_open: bool,
    cycles: std::collections::HashMap<usize, usize>,
    _lock: Option<std::fs::File>,
}
fn fonts(ctx: &Context) {
    let mut fonts = FontDefinitions::default();
    for path in [
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "C:/Windows/Fonts/segoeui.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
    ] {
        if let Ok(b) = std::fs::read(path) {
            fonts
                .font_data
                .insert("vn".into(), Arc::new(FontData::from_owned(b)));
            fonts
                .families
                .get_mut(&FontFamily::Proportional)
                .unwrap()
                .insert(0, "vn".into());
            break;
        }
    }
    let bold = FontFamily::Name("bold".into());
    let mut family = fonts.families[&FontFamily::Proportional].clone();
    for path in [
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "C:/Windows/Fonts/segoeuib.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ] {
        if let Ok(b) = std::fs::read(path) {
            fonts
                .font_data
                .insert("bold".into(), Arc::new(FontData::from_owned(b)));
            family.insert(0, "bold".into());
            break;
        }
    }
    fonts.families.insert(bold.clone(), family);
    ctx.set_fonts(fonts);
    for t in [Theme::Dark, Theme::Light] {
        ctx.style_mut_of(t, |s| {
            s.visuals.widgets.noninteractive.fg_stroke.color = if t == Theme::Dark {
                Color32::from_gray(213)
            } else {
                Color32::from_gray(58)
            };
            s.spacing.item_spacing = vec2(10., 10.);
            s.spacing.button_padding = vec2(14., 9.);
            s.spacing.interact_size.y = 34.;
            s.text_styles
                .insert(TextStyle::Body, FontId::proportional(16.));
            s.text_styles
                .insert(TextStyle::Button, FontId::new(14., bold.clone()));
            for w in [
                &mut s.visuals.widgets.inactive,
                &mut s.visuals.widgets.hovered,
                &mut s.visuals.widgets.active,
                &mut s.visuals.widgets.open,
            ] {
                w.corner_radius = 10.into();
            }
        });
    }
}
fn theme(ctx: &Context, dark: Option<bool>) {
    ctx.set_theme(match dark {
        Some(true) => ThemePreference::Dark,
        Some(false) => ThemePreference::Light,
        None => ThemePreference::System,
    });
}
fn main() -> eframe::Result {
    let icon = eframe::icon_data::from_png_bytes(include_bytes!("../../app-icon-192.png")).unwrap();
    let options = eframe::NativeOptions {
        viewport: ViewportBuilder::default()
            .with_icon(icon)
            .with_inner_size([1000., 600.])
            .with_min_inner_size([800., 560.]),
        ..Default::default()
    };
    eframe::run_native(
        "VocaNomi Native",
        options,
        Box::new(|cc| {
            let dir = dirs::data_local_dir()
                .ok_or("No local data directory")?
                .join("VocaNomiNative");
            std::fs::create_dir_all(&dir)?;
            let lock = std::fs::File::create(dir.join("session.lock"))?;
            lock.try_lock()
                .map_err(|_| "VocaNomi đã mở ở cửa sổ khác")?;
            let mut app = App::new(&cc.egui_ctx, dir.join("study.json"))?;
            app._lock = Some(lock);
            app.check(&cc.egui_ctx);
            Ok(Box::new(app))
        }),
    )
}
impl App {
    fn new(ctx: &Context, save_path: PathBuf) -> std::io::Result<Self> {
        let state = State::load(&save_path)?;
        fonts(ctx);
        theme(ctx, state.dark);
        let catalog = Arc::new(catalog());
        let course = catalog
            .courses
            .iter()
            .position(|c| c.id == state.course)
            .unwrap_or(3);
        let unit = catalog.courses[course]
            .units
            .iter()
            .position(|u| u.id == state.unit)
            .unwrap_or(0);
        let (tx, rx) = mpsc::channel();
        let img = image::load_from_memory(include_bytes!("../../app-icon-192.png"))
            .unwrap()
            .into_rgba8();
        let logo = ctx.load_texture(
            "logo",
            ColorImage::from_rgba_unmultiplied([img.width() as _, img.height() as _], &img),
            Default::default(),
        );
        let raw = include_bytes!(concat!(env!("OUT_DIR"), "/icons.rgba"));
        let icons = (0..13)
            .map(|i| {
                let sz = if i == 12 { 320 } else { 64 };
                let start = i * 64 * 64 * 4;
                ctx.load_texture(
                    format!("icon{i}"),
                    ColorImage::from_rgba_premultiplied([sz, sz], &raw[start..start + sz * sz * 4]),
                    Default::default(),
                )
            })
            .collect();
        let mut app = Self {
            icons,
            help: false,
            settings_open: false,
            cycles: Default::default(),
            catalog,
            course,
            unit,
            state,
            save_path,
            tx,
            rx,
            logo,
            page: Home,
            pos: 0,
            filter: 0,
            reveal: false,
            search: String::new(),
            ex: Default::default(),
            voice: None,
            progress: String::new(),
            notice: String::new(),
            session: Default::default(),
            login: String::new(),
            password: String::new(),
            busy: HashSet::new(),
            sync_after: None,
            chat: vec![],
            prompt: String::new(),
            update: Value::Null,
            update_text: String::new(),
            downloaded: None,
            images: VecDeque::new(),
            pending: HashSet::new(),
            _lock: None,
        };
        app.restore();
        Ok(app)
    }
    fn run(&self, ctx: &Context, f: impl FnOnce() -> Event + Send + 'static) {
        let tx = self.tx.clone();
        let ctx = ctx.clone();
        std::thread::spawn(move || {
            let _ = tx.send(f());
            ctx.request_repaint();
        });
    }
    fn check(&mut self, ctx: &Context) {
        if !self.busy.insert("update") {
            return;
        }
        let repo = self.catalog.repo.clone();
        self.update_text = "Đang kiểm tra phiên bản…".into();
        self.run(ctx, move || {
            Event::Response("update", services::check(&repo))
        });
    }
    fn request(&mut self, ctx: &Context, action: &'static str, data: Value) {
        if !self.busy.insert(action) {
            return;
        }
        let url = self.catalog.backend.clone();
        self.run(ctx, move || {
            Event::Response(action, call(&url, action, data))
        });
    }
    fn account(&self) -> String {
        format!(
            "{}:{}",
            self.session.uid, self.catalog.courses[self.course].prefix
        )
    }
    fn cursor(&self) -> String {
        format!("{}{}", self.account(), self.state.unit)
    }
    fn save(&mut self) {
        self.state.cursors.insert(self.cursor(), self.pos);
        if self.state.save(&self.save_path).is_err() {
            self.notice = "Chưa lưu được tiến độ. Hãy kiểm tra dung lượng ổ đĩa.".into();
        }
    }
    fn restore(&mut self) {
        let c = &self.catalog.courses[self.course];
        self.state.course = c.id.clone();
        self.state.unit = c
            .units
            .get(self.unit)
            .map_or(String::new(), |u| u.id.clone());
        self.pos = *self.state.cursors.get(&self.cursor()).unwrap_or(&0);
        self.state.marks.entry(self.account()).or_default();
        self.cycles.clear();
        self.ex = Exercise::default();
        self.filter = 0;
        self.search.clear();
        self.reveal = false;
        self.chat.clear();
        self.prompt.clear();
        self.notice.clear();
        self.stop();
    }
    fn marks(&self) -> &Marks {
        &self.state.marks[&self.account()]
    }
    fn toggle(&mut self, key: &str, fav: bool) {
        let a = self.account();
        let marks = self.state.marks.get_mut(&a).unwrap();
        marks.toggle(key, fav);
        self.save();
        if !self.session.uid.is_empty() {
            self.progress = "Chờ đồng bộ".into();
            self.sync_after = Some(Instant::now() + Duration::from_secs(2));
        }
    }
    fn sync(&mut self, ctx: &Context) {
        if self.session.uid.is_empty() || !self.busy.insert("sync") {
            return;
        }
        self.sync_after = None;
        self.progress = "Đang đồng bộ…".into();
        let uid = self.session.uid.clone();
        let course = self
            .catalog
            .courses
            .iter()
            .find(|c| {
                self.state
                    .marks
                    .get(&format!("{uid}:{}", c.prefix))
                    .is_some_and(Marks::dirty)
            })
            .unwrap_or(&self.catalog.courses[self.course]);
        let prefix = course.prefix.clone();
        let account = format!("{uid}:{prefix}");
        let sent = self.state.marks[&account].clone();
        let url = self.catalog.backend.clone();
        let token = self.session.token.clone();
        self.run(ctx, move || {
            let r = services::sync(&url, &token, &prefix, &sent);
            Event::Sync(account, sent, r)
        });
    }
    fn picture(&mut self, ctx: &Context, src: &str) -> Option<TextureHandle> {
        if src.is_empty() {
            return None;
        }
        if let Some((_, handle)) = self.images.iter().find(|(k, _)| k == src) {
            return handle.clone();
        }
        if self.pending.len() < 3 && self.pending.insert(src.to_owned()) {
            let key = src.to_owned();
            let url = self.catalog.backend.clone();
            self.run(ctx, move || {
                let image = services::picture(&url, &key);
                Event::Art(key, image)
            });
        }
        None
    }
    fn stop(&mut self) {
        if let Some(mut child) = self.voice.take() {
            let _ = child.kill();
            std::thread::spawn(move || {
                let _ = child.wait();
            });
        }
    }
    fn say(&mut self, word: &str, slow: bool) {
        self.stop();
        match services::speak(word, slow, self.state.voice) {
            Ok(c) => self.voice = Some(c),
            Err(_) => {
                self.notice = if cfg!(target_os = "linux") {
                    "Cần cài espeak-ng để nghe phát âm."
                } else {
                    "Không mở được giọng đọc hệ thống."
                }
                .into()
            }
        }
    }
    fn login_done(&mut self, token: String, r: Value) -> Result<(), String> {
        let uid = r["user"]["uid"]
            .as_str()
            .filter(|s| s.len() == 32 && s.bytes().all(|b| b.is_ascii_hexdigit()))
            .ok_or("Tài khoản không hợp lệ")?
            .to_owned();
        let data = &r["progress"]["data"];
        if !data.is_object() {
            return Err("Không lấy được tiến độ".into());
        }
        let all = self
            .catalog
            .courses
            .iter()
            .map(|c| Marks::read(data, &c.prefix))
            .collect::<Result<Vec<_>, _>>()?;
        for (c, remote) in self.catalog.courses.iter().zip(all) {
            self.state
                .marks
                .entry(format!("{uid}:{}", c.prefix))
                .or_default()
                .merge(&remote)
        }
        self.session = Session {
            token,
            uid,
            name: r["user"]["username"].as_str().unwrap_or_default().into(),
            teacher: r["user"]["role"] == "teacher" || r["user"]["isAdmin"] == true,
            ..Default::default()
        };
        self.restore();
        self.save();
        self.progress = "Đã nhận tiến độ".into();
        if self
            .state
            .marks
            .iter()
            .any(|(k, v)| k.starts_with(&format!("{}:", self.session.uid)) && v.dirty())
        {
            self.sync_after = Some(Instant::now());
        }
        Ok(())
    }
    fn tick(&mut self, ctx: &Context) {
        while let Ok(event) = self.rx.try_recv() {
            match event {
                Event::Art(key, img) => {
                    self.pending.remove(&key);
                    self.images.push_back((
                        key,
                        img.map(|i| ctx.load_texture("word", i, Default::default())),
                    ));
                    if self.images.len() > 32 {
                        self.images.pop_front();
                    }
                }
                Event::Login(token, result) => {
                    self.busy.remove("login");
                    if let Err(e) = result.and_then(|r| self.login_done(token, r)) {
                        self.notice = e
                    }
                }
                Event::Sync(key, sent, r) => {
                    self.busy.remove("sync");
                    match r {
                        Ok(remote) => {
                            let marks = self.state.marks.get_mut(&key).unwrap();
                            marks.ack(&sent);
                            marks.merge(&remote);
                            self.save();
                            self.progress = "Đã đồng bộ thẻ".into();
                            if self.state.marks.iter().any(|(k, v)| {
                                k.starts_with(&format!("{}:", self.session.uid)) && v.dirty()
                            }) {
                                self.sync_after = Some(Instant::now() + Duration::from_millis(500));
                            }
                        }
                        Err(e) => {
                            self.notice = e;
                            self.progress = "Đã lưu trên máy".into();
                        }
                    }
                }
                Event::Percent(n) => self.update_text = format!("Đang tải bản cập nhật   {n}%"),
                Event::Installing(r) => match r {
                    Ok(()) => ctx.send_viewport_cmd(ViewportCommand::Close),
                    Err(e) => {
                        self.busy.remove("install");
                        self.update_text = e
                    }
                },
                Event::Download(r) => {
                    self.busy.remove("download");
                    match r {
                        Ok(path) => {
                            self.update_text =
                                "Đã tải và xác minh SHA-256. Ứng dụng sẽ tự mở lại sau khi cài."
                                    .into();
                            self.downloaded = Some(path)
                        }
                        Err(e) => self.update_text = e,
                    }
                }
                Event::Response(action, r) => {
                    self.busy.remove(action);
                    if action == "ai_complete" && self.chat.is_empty() {
                        continue;
                    }
                    let v = match r {
                        Err(e) => {
                            if action == "update" {
                                self.update_text = e
                            } else {
                                self.notice = e
                            }
                            continue;
                        }
                        Ok(v) => v,
                    };
                    match action {
                        "update" => {
                            self.update_text = if v.is_null() {
                                "Chưa tìm thấy bản native mới hơn.".into()
                            } else {
                                format!("Đã có phiên bản {}", v["version"].as_str().unwrap_or(""))
                            };
                            self.update = v;
                            self.downloaded = None;
                        }
                        "classes_list" => self.session.classes = v["classes"].clone(),
                        "class_join" | "class_create" => {
                            self.session.room.clear();
                            self.request(ctx, "classes_list", json!({"token":self.session.token}));
                        }
                        "ranking_bundle" => self.session.rank = v["periods"].clone(),
                        "ai_complete" => {
                            if let Some(s) = v["answer"].as_str() {
                                self.chat.push(json!({"role":"assistant","content":s}))
                            } else {
                                self.notice =
                                    v["error"].as_str().unwrap_or("Chưa có câu trả lời").into()
                            }
                        }
                        _ => {}
                    }
                }
            }
        }
        if let Some(at) = self.sync_after {
            if at <= Instant::now() {
                if !self.busy.contains("sync") {
                    self.sync(ctx)
                }
            } else {
                ctx.request_repaint_after(at.saturating_duration_since(Instant::now()));
            }
        }
    }
}
impl Drop for App {
    fn drop(&mut self) {
        self.stop()
    }
}
impl eframe::App for App {
    fn logic(&mut self, ctx: &Context, _: &mut eframe::Frame) {
        self.tick(ctx)
    }
    fn ui(&mut self, ui: &mut Ui, _: &mut eframe::Frame) {
        if self.busy.contains("install") {
            CentralPanel::default().show(ui, |ui| {
                ui.spinner();
                ui.label("Đang xác minh và cài bản mới…");
            });
            return;
        }
        self.draw(ui);
        static READY: std::sync::Once = std::sync::Once::new();
        READY.call_once(update::acknowledge);
    }
}
#[cfg(test)]
mod gui_tests {
    use super::*;
    fn render(app: &mut App, ctx: &Context, size: Vec2, key: Option<Key>) {
        let mut input = RawInput {
            screen_rect: Some(Rect::from_min_size(Pos2::ZERO, size)),
            ..Default::default()
        };
        if let Some(key) = key {
            for pressed in [true, false] {
                input.events.push(eg::Event::Key {
                    key,
                    physical_key: None,
                    pressed,
                    repeat: false,
                    modifiers: Default::default(),
                })
            }
        }
        let mut out = ctx.run_ui(input, |ui| app.draw(ui));
        out.textures_delta.clear();
        assert!(!out.shapes.is_empty());
    }
    #[test]
    fn pages() {
        let temp = tempfile::tempdir().unwrap();
        let ctx = Context::default();
        let mut app = App::new(&ctx, temp.path().join("s")).unwrap();
        let size = vec2(800., 560.);
        app.state.mute_flip = true;
        for dark in [false, true] {
            theme(&ctx, Some(dark));
            for (page, _) in NAV {
                app.settings_open = false;
                app.page = page;
                render(&mut app, &ctx, size, None);
                render(&mut app, &ctx, vec2(1300., 840.), None);
            }
        }
        app.page = Study;
        app.settings_open = true;
        render(&mut app, &ctx, size, None);
        render(&mut app, &ctx, size, Some(Key::Space));
        assert!(!app.reveal, "modal must block study shortcuts");
        app.settings_open = false;
        render(&mut app, &ctx, size, None);
        render(&mut app, &ctx, size, Some(Key::Space));
        assert!(app.reveal);
        render(&mut app, &ctx, size, Some(Key::ArrowRight));
        assert_eq!(app.pos, 1);
        assert!(!app.reveal);
        app.page = Quiz;
        let cat = app.catalog.clone();
        let u = &cat.courses[app.course].units[app.unit];
        app.start(u, Mode::Meaning, vec![3]);
        assert_eq!(app.ex.qs[0].target, 3);
        render(&mut app, &ctx, size, None);
        app.ex.selected = Some(1);
        render(&mut app, &ctx, size, Some(Key::Enter));
        assert_eq!(app.ex.at, 1);
        render(&mut app, &ctx, size, None);
    }
}
