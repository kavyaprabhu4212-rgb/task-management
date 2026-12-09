import React from "react";

class ErrorBoundary extends React.Component {

    constructor(props) {
        super(props);

        this.state = {
            hasError: false
        };
    }

    // Update state when an error occurs
    static getDerivedStateFromError() {

        return {
            hasError: true
        };

    }

    // Log error details
    componentDidCatch(error, errorInfo) {

        console.error("Error caught:", error);

        console.error("Error Information:", errorInfo);

    }

    render() {

        if (this.state.hasError) {

            return (

                <div style={{
                    textAlign: "center",
                    marginTop: "100px"
                }}>

                    <h1>Oops! Something went wrong.</h1>

                    <p>
                        We are sorry for the inconvenience.
                    </p>

                    <button
                        onClick={() => window.location.reload()}
                    >
                        Try Again
                    </button>

                </div>

            );

        }

        return this.props.children;

    }

}

export default ErrorBoundary;