import { useEffect, useState } from "react"
import { addPropertyControls, ControlType } from "framer"

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const COURSES_URL =
    "https://syncsphere-hiv6.onrender.com/assignment/course-data"
const COUNTRY_URL =
    "https://syncsphere-hiv6.onrender.com/assignment/country-code"

const CURRENCY_SYMBOL: Record<string, string> = {
    IN: "₹",
    US: "$",
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type Course = {
    courseName: string
    courseCode: string
    description: string
    mainCategory: string
    shortCourse: string
    courseType: string
    pricePaise: number
    priceUsdCents: number
    mangoId: string
    refundable: boolean
}

type CourseState =
    | { status: "loading" }
    | { status: "error"; message: string }
    | { status: "empty" }
    | { status: "success"; courses: Course[] }

type CurrencyState =
    | { status: "loading" }
    | { status: "resolved"; code: string }
    | { status: "fallback"; code: string }

type Props = {
    fallbackCurrency: "IN" | "US"
    accentColor: string
}

// ---------------------------------------------------------------------------
// Fetch helpers — each one guards on response.ok AND validates shape,
// because failures here come back as valid JSON (e.g. {"detail": "gg"})
// and will not throw on res.json().
// ---------------------------------------------------------------------------

async function fetchCourses(): Promise<Course[]> {
    const res = await fetch(COURSES_URL)
    if (!res.ok) {
        throw new Error(`Courses request failed: HTTP ${res.status}`)
    }

    const data = await res.json()

    if (!Array.isArray(data)) {
        // e.g. { "detail": "this aint working dawg" } — valid JSON, wrong shape
        throw new Error("Courses response was not an array")
    }

    // The array itself can be valid while individual entries are malformed,
    // so check the fields we actually depend on for rendering (name + both
    // price fields). Anything missing these gets dropped rather than
    // crashing the whole render.
    const validCourses = data.filter(
        (item): item is Course =>
            item &&
            typeof item.courseName === "string" &&
            typeof item.pricePaise === "number" &&
            typeof item.priceUsdCents === "number"
    )

    return validCourses
}

async function fetchCountryCodeOnce(): Promise<string> {
    const res = await fetch(COUNTRY_URL)
    if (!res.ok) {
        throw new Error(`Country request failed: HTTP ${res.status}`)
    }

    const data = await res.json()

    // Expecting something like { "country_code": "IN" }.
    // Junk responses (e.g. { "detail": "FAAAAAAAAAAA" }) will fail this check.
    const code = data?.country_code
    if (typeof code !== "string" || (code !== "IN" && code !== "US")) {
        throw new Error("Country response missing a valid country_code")
    }

    return code
}

// Simple one-retry wrapper. Deliberately basic — refine backoff/attempts later.
async function fetchCountryCodeWithRetry(): Promise<string | null> {
    try {
        return await fetchCountryCodeOnce()
    } catch {
        try {
            return await fetchCountryCodeOnce()
        } catch {
            return null // caller falls back to the fallbackCurrency prop
        }
    }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function CoursesSection({
    fallbackCurrency = "US",
    accentColor = "#B9762F",
}: Partial<Props>) {
    const [courseState, setCourseState] = useState<CourseState>({
        status: "loading",
    })
    const [currencyState, setCurrencyState] = useState<CurrencyState>({
        status: "loading",
    })

    // Courses: fetched independently, rendered as soon as they resolve.
    useEffect(() => {
        let cancelled = false

        fetchCourses()
            .then((courses) => {
                if (cancelled) return
                if (courses.length === 0) {
                    setCourseState({ status: "empty" })
                } else {
                    setCourseState({ status: "success", courses })
                }
            })
            .catch((err) => {
                if (cancelled) return
                setCourseState({ status: "error", message: err.message })
            })

        return () => {
            cancelled = true
        }
    }, [])

    // Manual retry for the error state — re-runs fetchCourses() and resets
    // courseState. Kept separate from the mount effect above so that effect
    // (and its unmount-cancellation logic) stays untouched.
    const retryCourses = () => {
        setCourseState({ status: "loading" })

        fetchCourses()
            .then((courses) => {
                if (courses.length === 0) {
                    setCourseState({ status: "empty" })
                } else {
                    setCourseState({ status: "success", courses })
                }
            })
            .catch((err) => {
                setCourseState({ status: "error", message: err.message })
            })
    }

    // Currency: fully decoupled from course loading. Never blocks course render.
    useEffect(() => {
        let cancelled = false

        fetchCountryCodeWithRetry().then((code) => {
            if (cancelled) return
            if (code) {
                setCurrencyState({ status: "resolved", code })
            } else {
                setCurrencyState({
                    status: "fallback",
                    code: fallbackCurrency,
                })
            }
        })

        return () => {
            cancelled = true
        }
    }, [fallbackCurrency])

    return (
        <div
            style={{
                fontFamily: FONT_BODY,
                background: COLORS.bg,
                padding: "32px 24px",
            }}
        >
            <style>{SHEET}</style>
            <h2
                style={{
                    fontFamily: FONT_DISPLAY,
                    fontSize: 28,
                    color: COLORS.ink,
                    margin: "0 0 20px 0",
                }}
            >
                Courses
            </h2>
            {renderCourses(
                courseState,
                currencyState,
                accentColor,
                retryCourses
            )}
        </div>
    )
}

// ---------------------------------------------------------------------------
// Design tokens
// ---------------------------------------------------------------------------

const COLORS = {
    bg: "#FBFAF7",
    ink: "#20262B",
    inkSoft: "#5B6169",
    border: "#E5E1D6",
    card: "#FFFFFF",
    errorText: "#9B3B32",
}

const FONT_DISPLAY = 'ui-serif, Georgia, "Times New Roman", serif'
const FONT_BODY =
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif'

const SHEET = `
.csx-card {
    transition: transform 150ms ease, box-shadow 150ms ease;
}
.csx-card:hover {
    transform: translateY(-3px);
    box-shadow: 0 8px 20px rgba(32, 38, 43, 0.10);
}
`

// ---------------------------------------------------------------------------
// Render helpers
// ---------------------------------------------------------------------------

function renderCourses(
    courseState: CourseState,
    currencyState: CurrencyState,
    accentColor: string,
    retryCourses: () => void
) {
    switch (courseState.status) {
        case "loading":
            return <p style={{ color: COLORS.inkSoft }}>Loading courses...</p>

        case "error":
            return (
                <div title={courseState.message}>
                    <p
                        style={{
                            color: COLORS.errorText,
                            margin: "0 0 10px 0",
                        }}
                    >
                        We couldn't load courses right now — please try again in
                        a moment.
                    </p>
                    <button
                        onClick={retryCourses}
                        style={{
                            fontFamily: FONT_BODY,
                            fontSize: 13,
                            fontWeight: 600,
                            color: COLORS.errorText,
                            background: "transparent",
                            border: `1px solid ${COLORS.errorText}`,
                            borderRadius: 8,
                            padding: "6px 14px",
                            cursor: "pointer",
                        }}
                    >
                        Retry
                    </button>
                </div>
            )

        case "empty":
            return (
                <p style={{ color: COLORS.inkSoft }}>
                    No courses available right now.
                </p>
            )

        case "success":
            return (
                <div
                    style={{
                        display: "grid",
                        gridTemplateColumns:
                            "repeat(auto-fit, minmax(280px, 1fr))",
                        gap: 20,
                    }}
                >
                    {courseState.courses.map((course, i) => (
                        <CourseCard
                            key={course.mangoId ?? course.courseCode ?? i}
                            course={course}
                            currencyState={currencyState}
                            accentColor={accentColor}
                        />
                    ))}
                </div>
            )
    }
}

function CourseCard({
    course,
    currencyState,
    accentColor,
}: {
    course: Course
    currencyState: CurrencyState
    accentColor: string
}) {
    const badgeBg = `color-mix(in srgb, ${accentColor} 16%, white)`

    return (
        <div
            className="csx-card"
            style={{
                display: "flex",
                flexDirection: "column",
                background: COLORS.card,
                border: `1px solid ${COLORS.border}`,
                borderRadius: 12,
                overflow: "hidden",
            }}
        >
            <div style={{ height: 4, background: accentColor }} />

            <div
                style={{
                    padding: "18px 20px 20px 20px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                    flex: 1,
                }}
            >
                {course.mainCategory && (
                    <span
                        style={{
                            fontFamily: FONT_BODY,
                            fontSize: 11,
                            fontWeight: 600,
                            letterSpacing: "0.06em",
                            textTransform: "uppercase",
                            color: accentColor,
                        }}
                    >
                        {course.mainCategory}
                    </span>
                )}

                <h3
                    style={{
                        fontFamily: FONT_DISPLAY,
                        fontSize: 19,
                        lineHeight: 1.3,
                        color: COLORS.ink,
                        margin: 0,
                    }}
                >
                    {course.courseName}
                </h3>

                <p
                    style={{
                        fontFamily: FONT_BODY,
                        fontSize: 14,
                        lineHeight: 1.5,
                        color: COLORS.inkSoft,
                        margin: 0,
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                    }}
                >
                    {course.description}
                </p>

                <div
                    style={{
                        marginTop: "auto",
                        paddingTop: 12,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                    }}
                >
                    <span
                        style={{
                            fontFamily: FONT_BODY,
                            fontSize: 15,
                            fontWeight: 600,
                            color: accentColor,
                        }}
                    >
                        {renderPrice(course, currencyState)}
                    </span>

                    {course.refundable && (
                        <span
                            style={{
                                fontFamily: FONT_BODY,
                                fontSize: 11,
                                fontWeight: 600,
                                letterSpacing: "0.03em",
                                color: accentColor,
                                background: badgeBg,
                                borderRadius: 999,
                                padding: "4px 10px",
                                whiteSpace: "nowrap",
                            }}
                        >
                            Refundable
                        </span>
                    )}
                </div>
            </div>
        </div>
    )
}

function renderPrice(course: Course, currencyState: CurrencyState) {
    if (currencyState.status === "loading") {
        return "Loading price..."
    }

    const code = currencyState.code // "IN" or "US"
    const symbol = CURRENCY_SYMBOL[code] ?? ""

    // pricePaise is in paise (÷100 for rupees), priceUsdCents is in cents (÷100 for dollars)
    const amount =
        code === "IN" ? course.pricePaise / 100 : course.priceUsdCents / 100

    if (Number.isNaN(amount)) {
        return "(no price data)"
    }

    const formatted = `${symbol}${amount.toFixed(2)}`

    if (currencyState.status === "fallback") {
        return `${formatted} (default currency, country lookup failed)`
    }

    return formatted
}

// ---------------------------------------------------------------------------
// Framer property controls
// ---------------------------------------------------------------------------

addPropertyControls(CoursesSection, {
    fallbackCurrency: {
        type: ControlType.Enum,
        title: "Fallback Currency",
        options: ["IN", "US"],
        optionTitles: ["India (₹)", "United States ($)"],
        defaultValue: "US",
    },
    accentColor: {
        type: ControlType.Color,
        title: "Accent Color",
        defaultValue: "#B9762F",
    },
})
