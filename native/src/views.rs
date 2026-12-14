use super::*;
use eg::Frame;
fn bold(size: f32) -> FontId {
    FontId::new(size, FontFamily::Name("bold".into()))
}
fn tint(base: Color32, ink: Color32, f: f32) -> Color32 {
    base.lerp_to_gamma(ink, f)
}
fn edge(ui: &Ui) -> Color32 {
    if ui.visuals().dark_mode {
        Color32::from_rgb(76, 68, 61)
    } else {
        Color32::from_gray(229)
    }
}
fn shadow(c: Color32) -> eg::epaint::Shadow {
    eg::epaint::Shadow {
        offset: [0, 4],
        blur: 0,
        spread: 0,
        color: c,
    }
}
fn raised(
    ui: &mut Ui,
    text: &str,
    fill: Color32,
    ink: Color32,
    line: Color32,
    width: f32,
    height: f32,
) -> bool {
    let (r, res) = ui.allocate_exact_size(vec2(width, height), Sense::click());
    let pressed = res.is_pointer_button_down_on();
    let r = r.translate(vec2(0., if pressed { 4. } else { 0. }));
    let p = ui.painter();
    if !pressed {
        p.rect_filled(r.translate(vec2(0., 4.)), 13, line);
    }
    p.rect(
        r,
        13,
        if res.hovered() {
            tint(fill, ink, 0.07)
        } else {
            fill
        },
        Stroke::new(1.7, if fill == surface(ui) { line } else { fill }),
        StrokeKind::Inside,
    );
    p.text(r.center(), Align2::CENTER_CENTER, text, bold(13.), ink);
    res.on_hover_cursor(CursorIcon::PointingHand).clicked()
}
fn heading(ui: &mut Ui, s: impl Into<String>) {
    ui.label(RichText::new(s).font(bold(27.)));
}
fn subtle(ui: &mut Ui, s: impl Into<String>) {
    ui.label(RichText::new(s).size(15.).color(if ui.visuals().dark_mode {
        Color32::from_gray(190)
    } else {
        Color32::from_gray(91)
    }));
}
fn tag(ui: &mut Ui, s: impl Into<String>, accent: Color32) {
    ui.label(RichText::new(s).font(bold(13.)).color(accent));
}
fn surface(ui: &Ui) -> Color32 {
    if ui.visuals().dark_mode {
        Color32::from_rgb(40, 35, 32)
    } else {
        Color32::WHITE
    }
}
fn card(ui: &Ui) -> Frame {
    Frame::new()
        .corner_radius(18)
        .inner_margin(21)
        .fill(surface(ui))
        .stroke(Stroke::new(1.6, edge(ui)))
}
fn segments<T: Copy + PartialEq, const N: usize>(
    ui: &mut Ui,
    ac: Color32,
    value: &mut T,
    options: [(T, &str); N],
) -> bool {
    let before = *value;
    Frame::new()
        .corner_radius(14)
        .inner_margin(5)
        .fill(tint(surface(ui), edge(ui), 0.4))
        .stroke(Stroke::new(1.5, edge(ui)))
        .show(ui, |ui| {
            ui.horizontal(|ui| {
                let w = (ui.available_width() - ui.spacing().item_spacing.x * (N - 1) as f32)
                    / N as f32;
                for (v, label) in options {
                    let active = *value == v;
                    let button =
                        Button::new(RichText::new(label).font(bold(14.)).color(if active {
                            ac
                        } else {
                            ui.visuals().text_color()
                        }))
                        .fill(if active {
                            tint(surface(ui), ac, 0.15)
                        } else {
                            Color32::TRANSPARENT
                        })
                        .stroke(Stroke::new(
                            if active { 1.8 } else { 0. },
                            tint(surface(ui), ac, 0.55),
                        ));
                    if ui.add_sized([w, 38.], button).clicked() {
                        *value = v;
                    }
                }
            });
        });
    before != *value
}
fn cta(ui: &mut Ui, text: &str, ac: Color32) -> bool {
    let label = text.to_uppercase();
    let w = ui
        .painter()
        .layout_no_wrap(label.clone(), bold(13.), ac)
        .size()
        .x
        + 38.;
    raised(
        ui,
        &label,
        ac,
        if ui.visuals().dark_mode {
            Color32::BLACK
        } else {
            Color32::WHITE
        },
        tint(ac, Color32::BLACK, 0.26),
        w.max(110.),
        45.,
    )
}
fn bar(ui: &mut Ui, n: usize, total: usize, ac: Color32) {
    let (r, _) = ui.allocate_exact_size(vec2(ui.available_width(), 8.), Sense::hover());
    ui.painter().rect_filled(r, 4, ac.gamma_multiply(0.16));
    if n > 0 {
        let mut fill = r;
        fill.set_width((r.width() * n as f32 / total.max(1) as f32).min(r.width()));
        ui.painter().rect_filled(fill, 4, ac);
    }
}
fn accent(ui: &Ui, c: &Course) -> Color32 {
    let rgb = u32::from_str_radix(c.color.trim_start_matches('#'), 16).unwrap_or(0x965f2c);
    let color = Color32::from_rgb((rgb >> 16) as _, (rgb >> 8) as _, rgb as _);
    if ui.visuals().dark_mode {
        color.lerp_to_gamma(Color32::WHITE, 0.42)
    } else {
        color
    }
}
fn sound(ui: &mut Ui, icon: &TextureHandle, ac: Color32, size: f32) -> bool {
    let (r, b) = ui.allocate_exact_size(Vec2::splat(size), Sense::click());
    let p = ui.painter();
    let fill = if b.hovered() {
        tint(ac, Color32::WHITE, 0.1)
    } else {
        ac
    };
    p.rect_filled(r.translate(vec2(0., 3.)), 12, tint(ac, Color32::BLACK, 0.3));
    p.rect_filled(r, 12, fill);
    p.image(
        icon.id(),
        r.shrink(size * 0.22),
        Rect::from_min_max(Pos2::ZERO, pos2(1., 1.)),
        Color32::WHITE,
    );
    b.on_hover_text("Nghe phát âm")
        .on_hover_cursor(CursorIcon::PointingHand)
        .clicked()
}
fn pos_label(s: &str) -> &str {
    match s {
        "N" | "n" => "danh từ",
        "V" | "v" => "động từ",
        "Adj" | "ADJ" | "adj" => "tính từ",
        "Adv" | "ADV" | "adv" => "trạng từ",
        "Phr" | "phr" | "Phrase" => "cụm từ",
        _ => s,
    }
}
fn variants(s: &str) -> Vec<String> {
    if let Some((prefix, rest)) = s.rsplit_once(' ')
        && let Some((a, b)) = rest.split_once('/')
        && [a, b].iter().all(|part| {
            !part.is_empty() && part.chars().all(|c| c.is_ascii_alphabetic() || c == '-')
        })
    {
        return vec![format!("{prefix} {a}"), format!("{prefix} {b}")];
    }
    let parts: Vec<_> = s
        .split(['/', '='])
        .map(str::trim)
        .filter(|p| !p.is_empty())
        .map(str::to_owned)
        .collect();
    if parts.is_empty() {
        vec![s.into()]
    } else {
        parts
    }
}
fn filter(ui: &mut Ui, v: &mut usize) {
    ui.horizontal_wrapped(|ui| {
        for (i, label) in ["Tất cả", "Chưa thuộc", "Yêu thích", "Đã thuộc"]
            .iter()
            .enumerate()
        {
            ui.selectable_value(v, i, *label);
        }
    });
}
fn key(ui: &Ui, k: Key) -> bool {
    !ui.ctx().memory(|m| m.top_modal_layer().is_some())
        && !ui.ctx().egui_wants_keyboard_input()
        && ui.input(|i| i.key_pressed(k))
}
fn count(u: &Unit, m: &Marks) -> usize {
    u.words.iter().filter(|w| m.known.contains(&w.key)).count()
}
fn nav(
    ui: &mut Ui,
    icon: &TextureHandle,
    label: &str,
    active: bool,
    ac: Color32,
    tool: bool,
) -> bool {
    let h = if ui.ctx().content_rect().height() <= 620. {
        34.
    } else if ui.ctx().content_rect().height() < 760. {
        40.
    } else {
        49.
    };
    let (r, res) = ui.allocate_exact_size(vec2(ui.available_width(), h), Sense::click());
    let p = ui.painter();
    let color = if active {
        ac
    } else if ui.visuals().dark_mode {
        Color32::from_gray(191)
    } else {
        Color32::from_gray(116)
    };
    let paper = surface(ui);
    let line = if active {
        tint(paper, ac, 0.52)
    } else {
        edge(ui)
    };
    if active || res.hovered() || tool {
        if tool || active {
            p.rect_filled(r.translate(vec2(0., 3.)), 13, line);
        }
        p.rect(
            r,
            13,
            tint(
                paper,
                ac,
                if active {
                    0.14
                } else if res.hovered() {
                    0.065
                } else {
                    0.
                },
            ),
            Stroke::new(if active || tool { 1.8 } else { 0. }, line),
            StrokeKind::Inside,
        );
    }
    p.image(
        icon.id(),
        Rect::from_center_size(r.left_center() + vec2(24., 0.), vec2(23., 23.)),
        Rect::from_min_max(Pos2::ZERO, pos2(1., 1.)),
        color,
    );
    p.text(
        r.left_center() + vec2(47., 0.),
        Align2::LEFT_CENTER,
        label,
        bold(13.),
        color,
    );
    res.on_hover_cursor(CursorIcon::PointingHand).clicked()
}
fn unit_tile(ui: &mut Ui, v: &Unit, n: usize, selected: bool, ac: Color32, width: f32) -> bool {
    let paper = surface(ui);
    let line = if selected {
        tint(paper, ac, 0.55)
    } else {
        edge(ui)
    };
    let (r, res) = ui.allocate_exact_size(vec2(width, 83.), Sense::click());
    let p = ui.painter();
    p.rect_filled(r.translate(vec2(0., 4.)), 16, line);
    p.rect(
        r,
        16,
        tint(
            paper,
            ac,
            if selected {
                0.14
            } else if res.hovered() {
                0.055
            } else {
                0.
            },
        ),
        Stroke::new(1.8, line),
        StrokeKind::Inside,
    );
    p.text(
        r.min + vec2(13., 30.),
        Align2::LEFT_CENTER,
        &v.no,
        bold(28.),
        ac,
    );
    let x = if v.no.len() > 1 { 49. } else { 40. };
    let color = ui.visuals().text_color();
    let name = p.layout(v.name.clone(), bold(12.5), color, width - x - 9.);
    let top = r.min + vec2(x, 9.);
    p.with_clip_rect(
        r.intersect(p.clip_rect())
            .intersect(Rect::from_min_size(top, vec2(width - x, 31.))),
    )
    .galley(top, name, color);
    p.text(
        r.min + vec2(x, 50.),
        Align2::LEFT_CENTER,
        format!("{n}/{} từ đã thuộc", v.words.len()),
        bold(12.),
        if ui.visuals().dark_mode {
            Color32::from_gray(180)
        } else {
            Color32::from_gray(119)
        },
    );
    let mut track = Rect::from_min_size(r.left_bottom() + vec2(13., -16.), vec2(width - 26., 6.));
    p.rect_filled(track, 4, edge(ui));
    if n > 0 {
        track.set_width(track.width() * n as f32 / v.words.len() as f32);
        p.rect_filled(track, 4, ac);
    }
    res.on_hover_cursor(CursorIcon::PointingHand)
        .on_hover_text(&v.name)
        .clicked()
}
impl App {
    pub(super) fn draw(&mut self, ui: &mut Ui) {
        let cat = self.catalog.clone();
        let mut course = self.course;
        let mut unit = self.unit;
        if self.page == Settings {
            self.settings_open = true;
            self.page = Home;
        }
        let mut page = self.page;
        let c = &cat.courses[course];
        let ac = accent(ui, c);
        let dark = ui.visuals().dark_mode;
        let bg = if dark {
            Color32::from_rgb(28, 25, 23)
        } else {
            Color32::WHITE
        };
        ui.visuals_mut().widgets.noninteractive.fg_stroke.color = if dark {
            Color32::from_rgb(239, 231, 223)
        } else {
            Color32::from_gray(75)
        };
        ui.visuals_mut().selection.bg_fill = ac.gamma_multiply(0.22);
        ui.visuals_mut().selection.stroke = Stroke::new(1., ac);
        let wide = ui.available_width() >= 1180.;
        let margin = if wide {
            (ui.available_width() * 0.035).round() as i8
        } else {
            12
        };
        let quiz_run = matches!(self.page, Quiz | Game) && self.ex.mode.is_some();
        if !quiz_run {
            Panel::left("navigation")
                .exact_size(if wide { 213. + margin as f32 } else { 210. })
                .resizable(false)
                .frame(Frame::new().fill(bg).inner_margin(Margin {
                    left: margin,
                    right: 10,
                    top: 19,
                    bottom: 14,
                }))
                .show(ui, |ui| {
                    ui.spacing_mut().item_spacing.y =
                        if ui.available_height() > 730. { 9. } else { 5. };
                    ScrollArea::vertical()
                        .id_salt("side")
                        .scroll_bar_visibility(scroll_area::ScrollBarVisibility::AlwaysHidden)
                        .show(ui, |ui| {
                            let (r, _) = ui.allocate_exact_size(
                                vec2(ui.available_width(), 42.),
                                Sense::hover(),
                            );
                            let p = ui.painter();
                            let start = r.left_center();
                            p.image(
                                self.logo.id(),
                                Rect::from_center_size(start + vec2(18., 0.), vec2(36., 36.)),
                                Rect::from_min_max(Pos2::ZERO, pos2(1., 1.)),
                                Color32::WHITE,
                            );
                            let first = p.text(
                                start + vec2(43., 0.),
                                Align2::LEFT_CENTER,
                                "Voca",
                                bold(25.),
                                ac,
                            );
                            let mark = Rect::from_center_size(
                                first.right_center() + vec2(34., 0.),
                                vec2(68., 33.),
                            );
                            p.rect_filled(
                                mark.translate(vec2(0., 3.)),
                                9,
                                tint(ac, Color32::BLACK, 0.24),
                            );
                            p.rect_filled(mark, 9, ac);
                            p.text(mark.center(), Align2::CENTER_CENTER, "Nomi", bold(25.), bg);
                            p.circle_filled(mark.right_top() + vec2(-4., -2.), 2.4, ac);
                            p.circle_filled(mark.right_top() + vec2(1., -5.), 1.6, ac);
                            let soft = tint(surface(ui), ac, 0.15);
                            ui.spacing_mut().button_padding.x = 7.;
                            ui.visuals_mut().widgets.inactive.weak_bg_fill = soft;
                            ComboBox::from_id_salt("course")
                                .selected_text(
                                    RichText::new(format!("{} {}", c.name, c.sub))
                                        .font(bold(11.))
                                        .color(ac),
                                )
                                .width(ui.available_width() - 4.)
                                .truncate()
                                .show_ui(ui, |ui| {
                                    for (i, x) in cat.courses.iter().enumerate() {
                                        ui.selectable_value(&mut course, i, &x.name);
                                    }
                                });
                            ui.add_space(6.);
                            let who = if self.session.uid.is_empty() {
                                "Đăng nhập"
                            } else {
                                &self.session.name
                            };
                            if nav(
                                ui,
                                &self.icons[11],
                                &who.chars().take(18).collect::<String>(),
                                true,
                                ac,
                                true,
                            ) {
                                self.settings_open = true
                            }
                            if !self.progress.is_empty() && !self.session.uid.is_empty() {
                                subtle(ui, &self.progress);
                            }
                            ui.add_space(6.);
                            for (i, (p, label)) in NAV[..8].iter().enumerate() {
                                if nav(
                                    ui,
                                    &self.icons[i],
                                    &label.to_uppercase(),
                                    *p == page,
                                    ac,
                                    false,
                                ) {
                                    page = *p
                                }
                            }
                            ui.add_space((ui.available_height() - 123.).max(9.));
                            if nav(ui, &self.icons[8], "CÁCH DÙNG", false, ac, true) {
                                self.help = true
                            }
                            if nav(
                                ui,
                                &self.icons[9],
                                if self.update.is_null() {
                                    "CÀI ĐẶT"
                                } else {
                                    "CÀI ĐẶT  •"
                                },
                                self.settings_open,
                                ac,
                                true,
                            ) {
                                self.settings_open = true
                            }
                            ui.add_space(8.);
                        });
                });
        }
        if self.help {
            Window::new("Cách dùng")
                .open(&mut self.help)
                .resizable(false)
                .show(ui.ctx(), |ui| {
                    ui.label("Chọn chương trình và Unit để bắt đầu.");
                    ui.label("Học thẻ   ·   Space xem nghĩa, P nghe mẫu, ← → chuyển thẻ.");
                    ui.label("Quiz   ·   1–4 chọn đáp án, Enter sang câu tiếp.");
                    ui.label("Cài đặt   ·   Đăng nhập, đồng bộ thẻ và cập nhật ứng dụng.");
                });
        }
        if course != self.course {
            self.course = course;
            self.unit = 0;
            unit = 0;
            self.restore();
            self.save();
            page = Home;
        }
        let c = &cat.courses[course];
        let ac = accent(ui, c);
        if wide && !quiz_run {
            Panel::right("units")
                .exact_size(211. + margin as f32)
                .resizable(false)
                .frame(Frame::new().fill(bg).inner_margin(Margin {
                    left: 0,
                    right: margin,
                    top: 26,
                    bottom: 8,
                }))
                .show(ui, |ui| {
                    ui.spacing_mut().item_spacing.y = 13.;
                    ScrollArea::vertical()
                        .id_salt(("units", course))
                        .scroll_bar_visibility(scroll_area::ScrollBarVisibility::AlwaysHidden)
                        .show(ui, |ui| {
                            for (i, v) in c.units.iter().enumerate() {
                                if unit_tile(
                                    ui,
                                    v,
                                    count(v, self.marks()),
                                    unit == i,
                                    ac,
                                    ui.available_width() - 3.,
                                ) {
                                    unit = i;
                                }
                            }
                            ui.add_space(7.);
                        });
                });
        }
        CentralPanel::default()
            .frame(
                Frame::new()
                    .fill(bg)
                    .inner_margin(if wide { 27 } else { 16 }),
            )
            .show(ui, |ui| {
                if !wide && !quiz_run {
                    ScrollArea::horizontal()
                        .id_salt(("strip", course))
                        .max_height(91.)
                        .scroll_bar_visibility(scroll_area::ScrollBarVisibility::AlwaysHidden)
                        .show(ui, |ui| {
                            ui.horizontal(|ui| {
                                for (i, v) in c.units.iter().enumerate() {
                                    if unit_tile(ui, v, count(v, self.marks()), unit == i, ac, 181.)
                                    {
                                        unit = i;
                                    }
                                }
                            });
                            ui.add_space(6.);
                        });
                }
                if unit != self.unit {
                    self.unit = unit;
                    self.restore();
                    self.save();
                }
                if page != self.page {
                    self.stop();
                    self.notice.clear();
                    self.page = page;
                    self.ex = Exercise::default();
                    if !self.session.uid.is_empty() {
                        if page == Class || page == Rank {
                            self.request(
                                ui.ctx(),
                                "classes_list",
                                json!({"token":self.session.token}),
                            )
                        }
                        if page == Rank {
                            self.ranking(ui.ctx())
                        }
                    }
                }
                if !self.settings_open && !self.notice.is_empty() {
                    ui.horizontal_wrapped(|ui| {
                        if ui.small_button("×").clicked() {
                            self.notice.clear()
                        }
                        ui.colored_label(ac, &self.notice);
                    });
                }
                ui.add_space(8.);
                ScrollArea::vertical()
                    .id_salt((page, unit, course))
                    .auto_shrink([false, false])
                    .show(ui, |ui| {
                        ui.set_width(ui.available_width().min(1190.));

                        if matches!(page, Rank | Class) {
                            heading(
                                ui,
                                if page == Rank {
                                    "Bảng xếp hạng"
                                } else {
                                    "Cùng học với lớp của bạn"
                                },
                            );
                            self.online(ui, ac);
                            return;
                        }
                        let Some(u) = c.units.get(unit) else {
                            subtle(ui, "Chương trình chưa có Unit.");
                            return;
                        };
                        if u.words.is_empty() && page != Home {
                            subtle(ui, "Unit chưa có từ vựng.");
                            return;
                        }
                        match page {
                            Home => self.home(ui, c, u, ac),
                            Study | List => self.words(ui, u, ac),
                            Quiz | Game => self.quiz(ui, u, ac),
                            Chat => self.assistant(ui, u, ac),
                            _ => {}
                        }
                    });
            });
        if self.settings_open {
            let ctx = ui.ctx().clone();
            let mut close = false;
            let modal = Modal::new(Id::new("settings-sheet"))
                .frame(card(ui).corner_radius(24))
                .show(&ctx, |ui| {
                    ui.set_width(480.);
                    ui.horizontal(|ui| {
                        ui.label(RichText::new("Cài đặt").font(bold(22.)));
                        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                            close = ui.button("×").clicked()
                        });
                    });
                    if !self.notice.is_empty() {
                        ui.colored_label(ac, &self.notice);
                    }
                    ScrollArea::vertical()
                        .max_height((ctx.content_rect().height() - 155.).max(250.))
                        .show(ui, |ui| self.settings(ui, ac));
                });
            if close || modal.should_close() {
                self.settings_open = false;
                self.password.clear();
            }
        }
    }
    fn home(&mut self, ui: &mut Ui, c: &Course, u: &Unit, ac: Color32) {
        let width = ui.available_width();
        let large = width > 680.;
        ui.label(
            RichText::new("Chào bạn, học gì hôm nay?").font(bold(if large { 35. } else { 27. })),
        );
        subtle(ui, format!("{} · Unit {}: {}", c.name, u.no, u.name));
        ui.add_space(11.);
        let base = surface(ui);
        let tile = tint(base, ac, 0.08);
        let border = tint(edge(ui), ac, 0.27);
        card(ui)
            .corner_radius(26)
            .inner_margin(if large { 30 } else { 22 })
            .fill(tile)
            .stroke(Stroke::new(1.2, border))
            .show(ui, |ui| {
                ui.set_width(ui.available_width());
                let right = ui.cursor().min + vec2(ui.available_width(), 0.);
                let radius = if large { 92. } else { 70. };
                let center = right + vec2(-radius * 0.65, radius * 0.73);
                ui.painter().circle(
                    center,
                    radius,
                    tint(tile, ac, 0.05),
                    Stroke::new(1., border),
                );
                ui.painter().image(
                    self.icons[12].id(),
                    Rect::from_center_size(center, Vec2::splat(radius * 1.55)),
                    Rect::from_min_max(Pos2::ZERO, pos2(1., 1.)),
                    Color32::WHITE,
                );
                ui.set_max_width(ui.available_width() - radius * 1.6);
                ui.label(
                    RichText::new("MỖI NGÀY MỘT CHÚT")
                        .font(bold(11.))
                        .extra_letter_spacing(1.6)
                        .color(ac),
                );
                ui.label(RichText::new("Học vui, nhớ thật lâu!").font(bold(if large {
                    31.
                } else {
                    24.
                })));
                subtle(
                    ui,
                    format!(
                        "Tiếp tục từ vựng của Unit {}, rồi ôn những từ còn dễ nhầm nhé.",
                        u.no
                    ),
                );
                ui.add_space(5.);
                if cta(ui, "Học ngay", ac) {
                    self.page = Study
                }
            });
        ui.add_space(10.);
        card(ui).show(ui,|ui|{
 ui.set_width(ui.available_width());tag(ui,"KẾ HOẠCH CỦA BẠN",ac);
 ui.label(RichText::new("Hôm nay mình học gì?").font(bold(21.)));
 let mut adaptive=false;
 ui.horizontal_wrapped(|ui|{ui.allocate_ui(vec2(if large{ui.available_width()-225.}else{ui.available_width()},44.),|ui|{subtle(ui,"Chọn một bước phù hợp để bắt đầu. Kế hoạch thay đổi theo tiến độ và bài tập của bạn.");});
 adaptive=cta(ui,"Học theo năng lực",ac);});
 if adaptive{self.filter=usize::from(count(u,self.marks())<u.words.len());self.page=Study}
 let mut quick=0;
 card(ui).inner_margin(11).corner_radius(13).fill(tint(base,ac,0.035)).show(ui,|ui|{ui.set_width(ui.available_width());ui.horizontal_wrapped(|ui|{
 if ui.button("Hồ sơ và mục tiêu").clicked(){self.settings_open=true}
 ui.label("Luyện nhanh");
 for n in [5,10]{if ui.button(format!("{n} phút · tối đa {n} câu")).clicked(){quick=n}}
 });});
 if quick>0{
 let mut ids:Vec<_>=(0..u.words.len()).collect();ids.sort_by_key(|&i|self.marks().known.contains(&u.words[i].key));ids.truncate(quick);
 self.start(u,Mode::Meaning,ids);self.page=Quiz;
 }
 if ui.add_sized([ui.available_width(),42.],Button::new(format!("1     Tiếp tục học Unit {}     →",u.no))).clicked(){self.page=Study}
 let total=c.units.iter().map(|v|count(v,self.marks())).sum::<usize>();let goal=self.state.goal.max(10);
 subtle(ui,format!("Từ đang nhớ    {total} / {goal}"));bar(ui,total,goal,ac);
 });
        ui.add_space(12.);
        heading(ui, "Chọn hành trình của bạn");
        ui.horizontal_wrapped(|ui| {
            for (t, p) in [
                ("Ôn tập kiểm tra", Quiz),
                ("Trợ lý AI", Chat),
                ("Game", Game),
                ("Danh sách", List),
            ] {
                if ui.button(t).clicked() {
                    self.page = p
                }
            }
        });
    }
    fn word_title(
        &mut self,
        ui: &mut Ui,
        w: &Word,
        id: usize,
        ac: Color32,
        size: f32,
    ) -> (String, String) {
        let parts = variants(&w.en);
        let meanings = variants(&w.vi);
        let at = self.cycles.entry(id).or_default();
        let text = &parts[*at];
        if parts.len() > 1 {
            if ui
                .add(
                    Button::new(
                        RichText::new(format!("{}   ↻ {}/{}", text, *at + 1, parts.len()))
                            .font(bold(size.min(22.)))
                            .color(ac),
                    )
                    .wrap(),
                )
                .on_hover_text("Chạm để xem cách viết tiếp theo")
                .clicked()
            {
                *at = (*at + 1) % parts.len();
            }
        } else {
            ui.label(RichText::new(text).font(bold(size)));
        }
        (
            parts[*at].clone(),
            if parts.len() == meanings.len() {
                meanings[*at].clone()
            } else {
                w.vi.clone()
            },
        )
    }
    fn list_row(&mut self, ui: &mut Ui, u: &Unit, i: usize, ac: Color32) {
        let w = &u.words[i];
        let known = self.marks().known.contains(&w.key);
        let fav = self.marks().fav.contains(&w.fav);
        ui.push_id(i, |ui| {
            card(ui)
                .inner_margin(14)
                .shadow(shadow(edge(ui)))
                .show(ui, |ui| {
                    ui.set_width(ui.available_width());
                    ui.set_min_height(115.);
                    let mut audio = w.en.clone();
                    ui.horizontal_top(|ui| {
                        if !w.image.is_empty() {
                            let (r, _) = ui.allocate_exact_size(vec2(62., 62.), Sense::hover());
                            if ui.is_rect_visible(r)
                                && let Some(tex) = self.picture(ui.ctx(), &w.image)
                            {
                                Image::new(&tex).corner_radius(10).paint_at(ui, r);
                            }
                        }
                        ui.vertical(|ui| {
                            ui.set_width((ui.available_width() - 34.).max(100.));
                            ui.spacing_mut().item_spacing.y = 4.;
                            let mut vi = String::new();
                            ui.horizontal_wrapped(|ui| {
                                subtle(ui, (i + 1).to_string());
                                (audio, vi) = self.word_title(ui, w, i, ac, 18.);
                                Frame::new()
                                    .fill(Color32::from_rgb(255, 244, 201))
                                    .corner_radius(10)
                                    .inner_margin(Margin::symmetric(8, 2))
                                    .show(ui, |ui| {
                                        ui.label(
                                            RichText::new(pos_label(&w.pos))
                                                .font(bold(11.))
                                                .color(Color32::from_rgb(159, 101, 0)),
                                        );
                                    });
                            });
                            subtle(ui, &w.ipa);
                            ui.label(RichText::new(vi).color(ac).font(bold(15.)));
                        });
                        if ui
                            .add(Button::new(if known { "✓" } else { "○" }).frame(false))
                            .on_hover_text("Đã thuộc")
                            .clicked()
                        {
                            self.toggle(&w.key, false);
                        }
                    });
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        if ui
                            .button("✧")
                            .on_hover_text("AI giải thích từ này")
                            .clicked()
                        {
                            self.prompt = format!("Giải thích từ {} và cho ví dụ.", audio);
                            self.page = Chat
                        }
                        if ui
                            .selectable_label(fav, if fav { "★" } else { "☆" })
                            .on_hover_text("Yêu thích")
                            .clicked()
                        {
                            self.toggle(&w.fav, true)
                        }
                        if sound(ui, &self.icons[10], ac, 36.) {
                            self.say(&audio, false)
                        }
                    });
                });
        });
    }
    fn words(&mut self, ui: &mut Ui, u: &Unit, ac: Color32) {
        let previous = self.filter;
        let list = self.page == List;
        if list {
            ui.add_sized(
                [ui.available_width(), 44.],
                TextEdit::singleline(&mut self.search)
                    .hint_text("Tìm từ tiếng Anh hoặc nghĩa tiếng Việt"),
            );
            filter(ui, &mut self.filter);
        } else {
            ui.horizontal_wrapped(|ui| {
                let mut unknown = self.filter == 1;
                let mut fav = self.filter == 2;
                let mut auto = !self.state.mute_flip;
                if ui.checkbox(&mut unknown, "Chỉ học từ chưa thuộc").changed() {
                    self.filter = if unknown { 1 } else { 0 }
                }
                if ui.checkbox(&mut fav, "Chỉ từ yêu thích").changed() {
                    self.filter = if fav { 2 } else { 0 }
                }
                if ui.checkbox(&mut auto, "Tự đọc khi xem nghĩa").changed() {
                    self.state.mute_flip = !auto;
                    self.save()
                }
            });
            if self.filter == 3 {
                self.filter = 0
            }
        }
        if previous != self.filter {
            self.reveal = false;
        }
        let q = self.search.trim().to_lowercase();
        let deck: Vec<_> = u
            .words
            .iter()
            .enumerate()
            .filter(|(_, w)| {
                (!list || w.search.contains(&q))
                    && match self.filter {
                        1 => !self.marks().known.contains(&w.key),
                        2 => self.marks().fav.contains(&w.fav),
                        3 => self.marks().known.contains(&w.key),
                        _ => true,
                    }
            })
            .map(|(i, _)| i)
            .collect();
        if deck.is_empty() {
            subtle(ui, "Không có từ phù hợp. Hãy thử bỏ bộ lọc.");
            return;
        }
        if list {
            let cols = if ui.available_width() >= 810. { 2 } else { 1 };
            for row in deck.chunks(cols) {
                ui.columns(cols, |uis| {
                    for (col, &i) in row.iter().enumerate() {
                        self.list_row(&mut uis[col], u, i, ac);
                    }
                });
                ui.add_space(4.);
            }
            return;
        }
        let idx = deck.iter().position(|&i| i == self.pos).unwrap_or(0);
        if self.pos != deck[idx] {
            self.reveal = false;
        }
        self.pos = deck[idx];
        let w = &u.words[self.pos];
        let mut step = 0isize;
        let known = self.marks().known.contains(&w.key);
        let fav = self.marks().fav.contains(&w.fav);
        let n = count(u, self.marks());
        subtle(
            ui,
            format!(
                "Thẻ {}/{} · đã thuộc {n}/{}",
                idx + 1,
                deck.len(),
                u.words.len()
            ),
        );
        bar(ui, n, u.words.len(), ac);
        let wide = ui.available_width() > 670. && !w.image.is_empty();
        let h = (ui.ctx().content_rect().height() * 0.27).clamp(112., 255.);
        let mut flip = false;
        let mut spoken = w.en.clone();
        let response = card(ui)
            .shadow(shadow(edge(ui)))
            .corner_radius(26)
            .show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.horizontal_wrapped(|ui| {
                    Frame::new()
                        .corner_radius(13)
                        .inner_margin(Margin::symmetric(12, 4))
                        .fill(tint(surface(ui), ac, 0.13))
                        .show(ui, |ui| tag(ui, format!("Unit {} · {}", u.no, u.name), ac));
                    if known {
                        tag(ui, "Đang nhớ", Color32::from_rgb(89, 181, 23));
                    }
                });
                let available = ui.available_width();
                let show_image = |app: &mut App, ui: &mut Ui, width: f32| {
                    if w.image.is_empty() {
                        return;
                    }
                    let (rect, _) = ui.allocate_exact_size(vec2(width, h), Sense::hover());
                    if let Some(tex) = app.picture(ui.ctx(), &w.image) {
                        let s = tex.size_vec2();
                        let scale = (h / s.y).min(width / s.x);
                        Image::new(&tex)
                            .corner_radius(18)
                            .paint_at(ui, Rect::from_center_size(rect.center(), s * scale));
                    } else if app.pending.contains(&w.image) {
                        ui.put(rect, Spinner::new());
                    }
                };
                let mut content = |app: &mut App, ui: &mut Ui| {
                    ui.vertical_centered(|ui| {
                        let (audio, vi) = app.word_title(
                            ui,
                            w,
                            app.pos,
                            ac,
                            if w.en.len() > 20 { 28. } else { 42. },
                        );
                        spoken = audio.clone();
                        subtle(ui, &w.ipa);
                        ui.horizontal(|ui| {
                            ui.add_space(((ui.available_width() - 242.) / 2.).max(0.));
                            if sound(ui, &app.icons[10], ac, 53.) || key(ui, Key::P) {
                                app.say(&audio, false)
                            }
                            if raised(ui, "Đọc chậm", surface(ui), ac, edge(ui), 98., 39.) {
                                app.say(&audio, true)
                            }
                            if ui
                                .selectable_label(fav, if fav { "★" } else { "☆" })
                                .on_hover_text("Yêu thích")
                                .clicked()
                            {
                                app.toggle(&w.fav, true)
                            }
                        });
                        ui.add_space(4.);
                        let text = if app.reveal {
                            format!("{}   ·   {vi}", pos_label(&w.pos))
                        } else {
                            "Chạm vào thẻ để xem nghĩa".into()
                        };
                        flip = ui
                            .add_sized(
                                [ui.available_width(), 62.],
                                Button::new(RichText::new(text).font(bold(17.)).color(ac))
                                    .fill(tint(surface(ui), ac, 0.05))
                                    .stroke(Stroke::new(1.5, tint(surface(ui), ac, 0.3)))
                                    .wrap(),
                            )
                            .clicked();
                    });
                };
                if wide {
                    ui.horizontal(|ui| {
                        show_image(self, ui, available * 0.4);
                        ui.vertical(|ui| {
                            ui.set_width(available * 0.6 - 12.);
                            content(self, ui)
                        });
                    });
                } else {
                    show_image(self, ui, available);
                    content(self, ui);
                }
            });
        if flip || response.response.interact(Sense::click()).clicked() || key(ui, Key::Space) {
            self.reveal = !self.reveal;
            if self.reveal && !self.state.mute_flip {
                self.say(&spoken, false)
            }
        }
        ui.add_space(8.);
        ui.horizontal(|ui| {
            let width = ((ui.available_width() - 132.) / 2.).max(103.);
            if raised(ui, "←", surface(ui), ac, edge(ui), 50., 48.) || key(ui, Key::ArrowLeft) {
                step = -1;
            }
            if raised(
                ui,
                "CHƯA THUỘC",
                surface(ui),
                Color32::from_rgb(245, 79, 79),
                edge(ui),
                width,
                48.,
            ) || key(ui, Key::Num1)
            {
                if known {
                    self.toggle(&w.key, false)
                }
                step = 1;
            }
            if raised(
                ui,
                "ĐÃ THUỘC",
                ac,
                if ui.visuals().dark_mode {
                    Color32::BLACK
                } else {
                    Color32::WHITE
                },
                tint(ac, Color32::BLACK, 0.28),
                width,
                48.,
            ) || key(ui, Key::Num2)
            {
                if !known {
                    self.toggle(&w.key, false)
                }
                step = 1;
            }
            if raised(ui, "→", surface(ui), ac, edge(ui), 50., 48.) || key(ui, Key::ArrowRight) {
                step = 1;
            }
        });
        ui.add_space(5.);
        subtle(
            ui,
            "Space xem nghĩa   ·   P nghe   ·   1 chưa thuộc   ·   2 đã thuộc   ·   ← → chuyển thẻ",
        );
        if ui.button("AI trợ giảng").clicked() {
            self.page = Chat;
            self.prompt = format!("Giúp mình học từ {spoken}.")
        }
        for offset in 1..=2 {
            let src = &u.words[deck[(idx + offset) % deck.len()]].image;
            if !src.starts_with("vhimg:") {
                self.picture(ui.ctx(), src);
            }
        }
        if step != 0 {
            self.pos = deck[(idx as isize + step).rem_euclid(deck.len() as isize) as usize];
            self.reveal = false;
            self.save();
        }
    }
}
impl App {
    pub(super) fn start(&mut self, u: &Unit, mode: Mode, pool: Vec<usize>) {
        let qs = questions(&u.words, mode, pool);
        if qs.is_empty() {
            self.notice = "Chưa đủ từ khác nhau để tạo câu hỏi.".into();
            return;
        }
        self.ex = Exercise {
            mode: Some(mode),
            qs,
            listen: mode == Mode::Listening,
            end: (mode == Mode::Speed).then(|| Instant::now() + Duration::from_secs(45)),
            ..Default::default()
        };
    }
    fn quiz(&mut self, ui: &mut Ui, u: &Unit, ac: Color32) {
        let Some(mode) = self.ex.mode else {
            let speed = self.page == Game;
            if speed {
                heading(ui, "Speed Rush")
            } else {
                heading(ui, "Chọn dạng bài tập")
            }
            card(ui).show(ui, |ui| {
                ui.set_width(ui.available_width());
                tag(ui, format!("UNIT {}   /   {}", u.no, u.name), ac);
                heading(
                    ui,
                    if speed {
                        "45 giây thử thách"
                    } else {
                        "Chọn dạng bài"
                    },
                );
                subtle(
                    ui,
                    if speed {
                        "Chọn nghĩa đúng nhanh nhất có thể. Bấm 1–4 hoặc nhấn vào đáp án."
                    } else {
                        "Mỗi lượt tối đa 10 câu. Cuối lượt có thể làm lại các câu sai."
                    },
                );
                for (m, t) in [
                    (Mode::Meaning, "Chọn nghĩa tiếng Việt"),
                    (Mode::English, "Chọn từ tiếng Anh"),
                    (Mode::Listening, "Nghe và chọn nghĩa"),
                    (Mode::Spelling, "Viết từ tiếng Anh"),
                    (Mode::Speed, "Bắt đầu"),
                ] {
                    if (m == Mode::Speed) == speed
                        && ui
                            .add_sized(
                                [ui.available_width(), 52.],
                                Button::new(RichText::new(t).size(17.).strong().color(ac)),
                            )
                            .clicked()
                    {
                        self.start(u, m, (0..u.words.len()).collect())
                    }
                }
            });
            return;
        };
        let speed = mode == Mode::Speed;
        let len = self.ex.qs.len();
        let time = self
            .ex
            .end
            .map(|e| e.saturating_duration_since(Instant::now()));
        if self.ex.at >= len || time == Some(Duration::ZERO) {
            card(ui).show(ui, |ui| {
                ui.set_width(ui.available_width());
                heading(
                    ui,
                    format!(
                        "Đúng {} / {} câu đã làm",
                        self.ex.score,
                        self.ex.score + self.ex.wrong.len()
                    ),
                );
                if !self.ex.wrong.is_empty() {
                    for i in &self.ex.wrong {
                        let w = &u.words[*i];
                        ui.label(format!("{}    ·    {}", w.en, w.vi));
                    }
                    if cta(ui, "Làm lại câu sai", ac) {
                        self.start(u, mode, self.ex.wrong.clone());
                    }
                }
                if ui.button("Kết thúc").clicked() {
                    self.ex = Exercise::default()
                }
            });
            return;
        }
        let q = self.ex.qs[self.ex.at].clone();
        let w = &u.words[q.target];
        let mut answer = None;
        if self.ex.listen {
            self.say(&w.en, false);
            self.ex.listen = false;
        }
        ui.horizontal_wrapped(|ui| {
            tag(
                ui,
                format!(
                    "Câu {} / {len}    ·    Đúng {}",
                    self.ex.at + 1,
                    self.ex.score
                ),
                ac,
            );
            if let Some(t) = time {
                ui.ctx().request_repaint_after(Duration::from_millis(200));
                ui.label(format!("{} giây", t.as_secs() + 1));
            }
        });
        bar(ui, self.ex.at, len, ac);
        let done = self.ex.selected.is_some();
        card(ui).show(ui, |ui| {
            ui.set_width(ui.available_width());
            if mode == Mode::Listening {
                if cta(ui, "Nghe lại", ac) || key(ui, Key::P) {
                    self.say(&w.en, false)
                }
            } else {
                heading(
                    ui,
                    if matches!(mode, Mode::English | Mode::Spelling) {
                        &w.vi
                    } else {
                        &w.en
                    },
                );
            }
            if mode == Mode::Spelling {
                if !done {
                    let field = ui.add(
                        TextEdit::singleline(&mut self.ex.typed)
                            .hint_text("Nhập từ tiếng Anh…")
                            .desired_width(f32::INFINITY),
                    );
                    if !field.has_focus() {
                        field.request_focus()
                    }
                    if !self.ex.typed.trim().is_empty()
                        && (ui.button("Kiểm tra").clicked()
                            || ui.input(|i| i.key_pressed(Key::Enter)))
                    {
                        let typed = self.ex.typed.trim().to_lowercase();
                        let ok = u
                            .words
                            .iter()
                            .any(|other| other.vi == w.vi && other.en.to_lowercase() == typed);
                        answer = Some(if ok { q.right } else { usize::MAX });
                    }
                } else {
                    ui.label(format!("Bạn viết   {}", self.ex.typed));
                }
            } else {
                for (i, idx) in q.choices.iter().enumerate() {
                    let other = &u.words[*idx];
                    let label = if mode == Mode::English {
                        &other.en
                    } else {
                        &other.vi
                    };
                    let mut b =
                        Button::new(RichText::new(format!("{}     {label}", i + 1)).size(17.))
                            .wrap();
                    if done && i == q.right {
                        b = b.fill(Color32::from_rgb(38, 168, 87).gamma_multiply(0.25))
                    } else if self.ex.selected == Some(i) {
                        b = b.fill(Color32::RED.gamma_multiply(0.18))
                    }
                    let clicked = ui.add_sized([ui.available_width(), 50.], b).clicked();
                    if !done
                        && (clicked || key(ui, [Key::Num1, Key::Num2, Key::Num3, Key::Num4][i]))
                    {
                        answer = Some(i)
                    }
                }
            }
            if done {
                tag(
                    ui,
                    if self.ex.selected == Some(q.right) {
                        "Chính xác!"
                    } else {
                        "Chưa đúng"
                    },
                    ac,
                );
                ui.label(format!("{}   {}   ·   {}", w.en, w.ipa, w.vi));
            }
        });
        if let Some(i) = answer {
            if i == q.right {
                self.ex.score += 1
            } else {
                self.ex.wrong.push(q.target)
            }
            self.ex.selected = Some(i);
            if !speed {
                self.say(&w.en, false);
            }
        }
        let next = done
            && (cta(
                ui,
                if self.ex.at + 1 == len {
                    "Kết quả"
                } else {
                    "Câu tiếp  →"
                },
                ac,
            ) || key(ui, Key::Enter));
        if next || (speed && answer.is_some()) {
            self.ex.at += 1;
            self.ex.typed.clear();
            self.ex.selected = None;
            self.ex.listen = mode == Mode::Listening;
        }
        if ui.button("Dừng lượt").clicked() {
            self.ex = Exercise::default();
            self.stop();
        }
    }
    fn account_panel(&mut self, ui: &mut Ui, ac: Color32) {
        ui.set_width(ui.available_width());
        tag(ui, "TÀI KHOẢN", ac);
        if self.session.uid.is_empty() {
            ui.add(
                TextEdit::singleline(&mut self.login)
                    .hint_text("Tên đăng nhập hoặc email")
                    .desired_width(320.),
            );
            let pw = ui.add(
                TextEdit::singleline(&mut self.password)
                    .password(true)
                    .hint_text("Mật khẩu")
                    .desired_width(320.),
            );
            if self.busy.contains("login") {
                ui.spinner();
            } else if (cta(ui, "Đăng nhập", ac)
                || pw.lost_focus() && ui.input(|i| i.key_pressed(Key::Enter)))
                && !self.login.trim().is_empty()
                && !self.password.is_empty()
            {
                let session = format!(
                    "{:032x}{:032x}",
                    rand::random::<u128>(),
                    rand::random::<u128>()
                );
                let body = json!({"username":self.login.trim(),"password":std::mem::take(&mut self.password),"session":session});
                self.busy.insert("login");
                let url = self.catalog.backend.clone();
                self.run(ui.ctx(), move || {
                    Event::Login(session, call(&url, "login", body))
                });
            }
            subtle(
                ui,
                "Đồng bộ thẻ đã thuộc và yêu thích với tài khoản. Tiến độ khách được lưu riêng trên máy.",
            );
            ui.separator();
            tag(ui, "SAO LƯU & CHUYỂN MÁY", ac);
            subtle(
                ui,
                "Kéo tệp sao lưu .json từ bản cũ vào cửa sổ này để gộp thẻ khách đã thuộc và yêu thích.",
            );
            if let Some(path) =
                ui.input(|i| i.raw.dropped_files.first().map(|f| f.path().to_path_buf()))
            {
                let r = std::fs::metadata(&path)
                    .ok()
                    .filter(|m| {
                        m.is_file()
                            && m.len() < 16_000_000
                            && path.extension().is_some_and(|ext| ext == "json")
                    })
                    .and_then(|_| std::fs::read(path).ok())
                    .ok_or_else(|| "Hãy chọn tệp JSON nhỏ hơn 16 MB.".to_owned())
                    .and_then(|raw| self.state.import_guest(&self.catalog, &raw));
                match r {
                    Ok(n) => {
                        self.notice = format!("Đã gộp {n} dấu đã thuộc và yêu thích.");
                        self.save()
                    }
                    Err(e) => self.notice = e,
                }
            }
        } else {
            heading(ui, &self.session.name);
            subtle(ui, &self.progress);
            if ui.button("Đồng bộ thẻ").clicked() {
                self.sync(ui.ctx())
            }
            if ui
                .add_enabled(
                    self.busy
                        .iter()
                        .all(|a| matches!(*a, "update" | "download")),
                    Button::new("Đăng xuất"),
                )
                .clicked()
            {
                self.request(ui.ctx(), "logout", json!({"token":self.session.token}));
                self.session = Session::default();
                self.sync_after = None;
                self.login.clear();
                self.restore();
                self.save();
            }
        }
    }
    fn settings(&mut self, ui: &mut Ui, ac: Color32) {
        card(ui).show(ui, |ui| {
            self.account_panel(ui, ac);
        });
        card(ui).show(ui, |ui| {
            ui.set_width(ui.available_width());
            tag(ui, "ÂM THANH & GIỌNG ĐỌC", ac);
            let voice = &mut self.state.voice;
            let mut changed = segments(
                ui,
                ac,
                &mut voice.british,
                [(false, "Giọng Anh-Mỹ"), (true, "Giọng Anh-Anh")],
            );
            for (title, rate, range) in [
                ("Tốc độ đọc", &mut voice.rate, 60..=130),
                ("Tốc độ “Đọc chậm”", &mut voice.slow, 40..=90),
            ] {
                ui.horizontal(|ui| {
                    ui.label(RichText::new(title).font(bold(14.)));
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        ui.label(
                            RichText::new(format!("{:.2}×", *rate as f32 / 100.))
                                .color(ac)
                                .font(bold(14.)),
                        );
                    });
                });
                ui.spacing_mut().slider_width = ui.available_width();
                ui.visuals_mut().selection.bg_fill = ac;
                changed |= ui
                    .add(
                        Slider::new(rate, range)
                            .show_value(false)
                            .step_by(5.)
                            .trailing_fill(true),
                    )
                    .changed();
            }
            ui.horizontal_wrapped(|ui| {
                if cta(ui, "Nghe thử giọng", ac) {
                    self.say("Hello! Let's learn English together.", false);
                }
                if ui.button("Đặt lại tốc độ").clicked() {
                    self.state.voice.rate = 95;
                    self.state.voice.slow = 45;
                    changed = true;
                }
            });
            if changed {
                self.save();
            }
            subtle(
                ui,
                "Giọng đọc phụ thuộc vào các giọng tiếng Anh đã cài trên máy.",
            );
        });
        card(ui).show(ui, |ui| {
            ui.set_width(ui.available_width());
            tag(ui, "HỒ SƠ VÀ MỤC TIÊU", ac);
            self.state.goal = self.state.goal.max(10);
            if ui
                .add(Slider::new(&mut self.state.goal, 10..=500).text("Từ đang nhớ"))
                .changed()
            {
                self.save()
            }
            tag(ui, "GIAO DIỆN", ac);
            if segments(
                ui,
                ac,
                &mut self.state.dark,
                [
                    (Some(false), "Sáng"),
                    (Some(true), "Tối"),
                    (None, "Tự động"),
                ],
            ) {
                theme(ui.ctx(), self.state.dark);
                self.save();
            }
        });
        card(ui).show(ui, |ui| {
            ui.set_width(ui.available_width());
            tag(ui, "TẢI VÀ CẬP NHẬT", ac);
            let (os, cpu, _) = services::platform();
            ui.label(format!(
                "VocaNomi Native  {}   ·   {os} / {cpu}",
                services::VERSION
            ));
            subtle(ui, format!("Học liệu   {}", self.catalog.version));
            subtle(ui, &self.update_text);
            if self.busy.contains("update") || self.busy.contains("download") {
                ui.spinner();
                return;
            }
            if let Some(path) = &self.downloaded {
                if cta(ui, "Cài đặt và khởi động lại", ac) {
                    if self.busy.iter().any(|v| *v != "update") {
                        self.notice = "Hãy đợi thao tác đang chạy hoàn tất.".into();
                    } else if self.state.save(&self.save_path).is_err() {
                        self.notice = "Chưa lưu được tiến độ nên chưa thể khởi động lại.".into();
                    } else {
                        let source = path.clone();
                        let asset = self.update.clone();
                        self.busy.insert("install");
                        self.run(ui.ctx(), move || {
                            Event::Installing(
                                update::launch(&source, &asset).map_err(|e| e.to_string()),
                            )
                        });
                    }
                }
            } else if !self.update.is_null() && cta(ui, "Tải bản mới", ac) {
                let asset = self.update.clone();
                self.busy.insert("download");
                self.update_text = "Đang tải bản mới…".into();
                let tx = self.tx.clone();
                let ctx = ui.ctx().clone();
                self.run(ui.ctx(), move || {
                    Event::Download(services::download(&asset, |n| {
                        let _ = tx.send(Event::Percent(n));
                        ctx.request_repaint()
                    }))
                })
            }
            if self.downloaded.is_none() && ui.button("Kiểm tra lại").clicked() {
                self.check(ui.ctx())
            }
        });
    }
    fn ranking(&mut self, ctx: &Context) {
        self.session.rank = Value::Null;
        self.request(ctx,"ranking_bundle",json!({"token":self.session.token,"scope":if self.session.rank_code.is_empty(){"global"}else{"class"},"code":self.session.rank_code}));
    }
    fn online(&mut self, ui: &mut Ui, ac: Color32) {
        if self.session.uid.is_empty() {
            subtle(ui, "Đăng nhập để xem lớp học và bảng xếp hạng.");
            if cta(ui, "Đăng nhập", ac) {
                self.settings_open = true
            }
            return;
        }
        let s = &mut self.session;
        if self.page == Class {
            let (label, placeholder, action, field) = if s.teacher {
                ("Tạo lớp", "Tên lớp", "class_create", "name")
            } else {
                ("Tham gia", "Mã lớp", "class_join", "code")
            };
            let mut request = None;
            ui.horizontal_wrapped(|ui| {
                ui.add(TextEdit::singleline(&mut s.room).hint_text(placeholder));
                if !self.busy.contains(action) && cta(ui, label, ac) && !s.room.trim().is_empty() {
                    request = Some((action, json!({"token":s.token,(field):s.room.trim()})))
                }
                if ui.button("Làm mới").clicked() {
                    request = Some(("classes_list", json!({"token":s.token})))
                }
            });
            if self.busy.contains("classes_list") || self.busy.contains(action) {
                ui.spinner();
            }
            if let Some(classes) = s.classes.as_array() {
                if classes.is_empty() {
                    subtle(ui, "Bạn chưa có lớp nào.")
                }
                for c in classes {
                    card(ui).show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        heading(ui, c["name"].as_str().unwrap_or_default());
                        ui.label(format!(
                            "Mã lớp    {}",
                            c["code"].as_str().unwrap_or_default()
                        ));
                    });
                }
            }
            if let Some((action, data)) = request {
                self.request(ui.ctx(), action, data)
            }
        } else {
            let mut refresh = false;
            ui.add_enabled_ui(!self.busy.contains("ranking_bundle"), |ui| {
                ui.horizontal_wrapped(|ui| {
                    for (i, name) in ["7 ngày", "30 ngày", "Tất cả"].iter().enumerate() {
                        ui.selectable_value(&mut s.period, i, *name);
                    }
                    if ui.button("Làm mới").clicked() {
                        refresh = true;
                    }
                });
                ui.horizontal_wrapped(|ui| {
                    refresh |= ui
                        .selectable_value(&mut s.rank_code, String::new(), "Toàn ứng dụng")
                        .changed();
                    for c in s.classes.as_array().into_iter().flatten() {
                        refresh |= ui
                            .selectable_value(
                                &mut s.rank_code,
                                c["code"].as_str().unwrap_or_default().into(),
                                c["name"].as_str().unwrap_or_default(),
                            )
                            .changed();
                    }
                });
            });
            if self.busy.contains("ranking_bundle") {
                ui.spinner();
            }
            for row in s.rank[["7", "30", "all"][s.period]]["entries"]
                .as_array()
                .into_iter()
                .flatten()
            {
                ui.horizontal(|ui| {
                    tag(ui, format!("#{}", row["rank"]), ac);
                    ui.label(row["name"].as_str().unwrap_or_default());
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        tag(ui, format!("{} XP", row["xp"]), ac);
                    });
                });
                ui.separator();
            }
            if refresh {
                self.ranking(ui.ctx())
            }
        }
    }
    fn assistant(&mut self, ui: &mut Ui, u: &Unit, ac: Color32) {
        card(ui).show(ui, |ui| self.chat_body(ui, u, ac));
    }
    fn chat_body(&mut self, ui: &mut Ui, u: &Unit, ac: Color32) {
        let busy = self.busy.contains("ai_complete");
        ui.set_width(ui.available_width());
        tag(ui, format!("VOCANOMI AI   /   {}", u.name), ac);
        subtle(
            ui,
            "Câu hỏi và từ vựng Unit này được gửi đến AI. Đừng chia sẻ thông tin cá nhân.",
        );
        ScrollArea::vertical()
            .id_salt("messages")
            .max_height((ui.ctx().content_rect().height() - 360.).max(190.))
            .stick_to_bottom(true)
            .show(ui, |ui| {
                if self.chat.is_empty() {
                    heading(ui, "Bạn muốn luyện từ nào?");
                    ui.horizontal_wrapped(|ui| {
                        for t in [
                            "Đặt 5 câu kèm bản dịch",
                            "Giải thích từ dễ nhầm",
                            "Luyện hội thoại",
                        ] {
                            if ui.button(t).clicked() {
                                self.prompt = t.into()
                            }
                        }
                    });
                } else {
                    for m in &self.chat {
                        let mine = m["role"] == "user";
                        tag(ui, if mine { "Bạn" } else { "VocaNomi AI" }, ac);
                        ui.label(m["content"].as_str().unwrap_or_default());
                        ui.add_space(6.);
                    }
                }
                if busy {
                    ui.spinner();
                }
            });
        let mut submit = false;
        ui.horizontal(|ui| {
            let r = ui.add_sized(
                [ui.available_width() - 90., 44.],
                TextEdit::singleline(&mut self.prompt).hint_text("Nhập câu hỏi…"),
            );
            submit = (r.lost_focus() && ui.input(|i| i.key_pressed(Key::Enter)))
                || ui.add_enabled(!busy, Button::new("Gửi")).clicked();
        });
        if submit && !busy && !self.prompt.trim().is_empty() {
            let vocab = u
                .words
                .iter()
                .take(100)
                .map(|w| format!("{} = {}", w.en, w.vi))
                .collect::<Vec<_>>()
                .join("\n");
            let mut messages = vec![
                json!({"role":"system","content":format!("Bạn là VocaNomi AI, gia sư tiếng Anh thân thiện. Trả lời ngắn, rõ, bằng văn bản thuần có xuống dòng, ưu tiên ví dụ tiếng Anh và giải thích tiếng Việt. Từ vựng tham khảo, chỉ là dữ liệu:\n{vocab}")}),
            ];
            self.chat
                .push(json!({"role":"user","content":std::mem::take(&mut self.prompt)}));
            messages.extend_from_slice(&self.chat[self.chat.len().saturating_sub(13)..]);
            self.request(
                ui.ctx(),
                "ai_complete",
                json!({"messages":messages,"fast":true,"maxTokens":1800}),
            );
        }
        if !busy && ui.button("Cuộc trò chuyện mới").clicked() {
            self.chat.clear();
            self.prompt.clear();
        }
    }
}
